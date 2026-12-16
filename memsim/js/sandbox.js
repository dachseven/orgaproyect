// ── First pass: build label map from source ──
function buildLabelMap(lines) {
  const labels = {};   // labelName → line index in filteredLines
  const filtered = []; // lines with labels stripped but label position noted
  lines.forEach((raw, i) => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith(';')) { filtered.push(raw); return; }
    // Label: line starts with  word:  or  word:  followed by instruction
    const lblMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)/);
    if (lblMatch) {
      labels[lblMatch[1].toLowerCase()] = filtered.length;
      const rest = lblMatch[2].trim();
      filtered.push(rest ? raw.replace(/^[^:]+:\s*/, '') : ''); // keep rest or empty
    } else {
      filtered.push(raw);
    }
  });
  return { labels, filtered };
}

function runSandbox() {
  const code = document.getElementById('code-editor').value;
  const rawLines = code.split('\n');
  const output = document.getElementById('output-exec');

  // Reset state
  regs = createRegs();
  stack = [];
  modifiedRegs.clear(); modifiedMem.clear();
  highlightedRegs.clear(); highlightedMem.clear();

  const isOcuns = ARCH_DEFS[currentArch]?.ocuns;

  // For OCUNS: use PC-based execution with label support
  if (isOcuns) {
    runOcunsProgram(rawLines, output);
    return;
  }

  // ── Non-OCUNS: original sequential execution ──
  let html = '';
  let lineNum = 0;
  const mathLines = [];
  const explainLines = [];
  let totalMemAccesses = 0;
  let maxStackDepth = 0;

  rawLines.forEach((rawLine, i) => {
    const line = rawLine.trim();
    if (!line || line.startsWith(';')) {
      if (line.startsWith(';')) {
        html += outLine('›', `<span style="color:var(--text3)">${escHtml(rawLine)}</span>`);
      }
      return;
    }
    lineNum++;
    const r = executeInstruction(rawLine);

    const memReads  = (r.readAddrs  || []).length;
    const memWrites = (r.memWrites  || []).length;
    const lineMemAccess = memReads + memWrites;
    totalMemAccesses += lineMemAccess;

    r.regWrites?.forEach(w => { regs[w.reg]=w.val; modifiedRegs.add(w.reg); highlightedRegs.add(w.reg); });
    r.memWrites?.forEach(w => { writeMem(w.addr,w.val); modifiedMem.add(w.addr); highlightedMem.add(w.addr); });
    if (currentArch === 'addr0' && stack.length > maxStackDepth) maxStackDepth = stack.length;

    const memTag = lineMemAccess > 0
      ? `<span style="font-family:var(--mono);font-size:9px;padding:1px 6px;border-radius:6px;background:rgba(255,166,87,0.18);border:1px solid rgba(255,166,87,0.45);color:var(--orange);margin-left:6px">🔁 ${lineMemAccess} MEM</span>`
      : '';

    if (!r.ok) {
      html += outLine(`<span style="color:var(--pink)">${lineNum}</span>`, `<span class="msg err">✗ ERROR: ${escHtml(r.err)}</span>`);
      html += outLine('', `<span class="msg" style="color:var(--text3)">  → ${escHtml(rawLine.trim())}</span>`);
    } else if (r.msg) {
      html += outLine(`<span style="color:var(--text3)">${lineNum}</span>`,
        `<span class="msg ok">✓</span> <span class="msg">${escHtml(r.msg)}</span>${memTag}`);
      if (r.explain) explainLines.push({n:lineNum, text:r.explain, instr:rawLine.trim(), memAccess:lineMemAccess});
      if (r.mathExpr) mathLines.push({n:lineNum, text:r.mathExpr, instr:rawLine.trim()});
    }
  });

  finalizeSandboxOutput(html, explainLines, mathLines, totalMemAccesses, maxStackDepth, rawLines);
}

// ══════════════════════════════════════════════════════════
// OCUNS PC-BASED EXECUTOR
// ══════════════════════════════════════════════════════════
function runOcunsProgram(rawLines, output) {
  const { labels, filtered } = buildLabelMap(rawLines);

  // Helper: resolve a label or hex/decimal offset to a line index
  function resolveTarget(tok, currentPC) {
    const t = tok.trim();
    // Named label
    if (labels[t.toLowerCase()] !== undefined) return labels[t.toLowerCase()];
    // Hex  0x1F
    if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t, 16);
    // Decimal / signed offset
    const n = parseInt(t);
    if (!isNaN(n)) return n; // treat as absolute line index for simplicity
    return null;
  }

  // Helpers for OCUNS registers (R0-R15 / R0-R9, RA-RF)
  function ocunsReg(tok) {
    const t = tok?.trim();
    if (!t) return null;
    const mNum = t.match(/^R(\d+)$/i);
    if (mNum) {
      const n = parseInt(mNum[1], 10);
      if (n < 0 || n > 15) return null;
      return 'R' + n;
    }
    const mHex = t.match(/^R([A-F])$/i);
    if (mHex) return 'R' + parseInt(mHex[1], 16);
    return null;
  }
  function ocunsAddr(tok) {
    const m = tok?.trim().match(/^(-?\d+|0x[0-9a-f]+)\(R(\d+|[A-F])\)$/i);
    if (!m) return null;
    const offset = parseInt(m[1], /^0x/i.test(m[1]) ? 16 : 10);
    const rn = /^[A-F]$/i.test(m[2]) ? parseInt(m[2], 16) : parseInt(m[2], 10);
    if (rn < 0 || rn > 15) return null;
    const rk = 'R' + rn;
    const base = rk === 'R15' ? 0 : (regs[rk] || 0);
    return { addr: base + offset, reg: rk, offset };
  }
  function parseOcunsImm(tok) {
    if (!tok) return NaN;
    const imm = tok.trim();
    if (/^0x[0-9a-f]+$/i.test(imm)) return parseInt(imm, 16);
    if (/^[0-9a-f]+h$/i.test(imm)) return parseInt(imm.slice(0, -1), 16);
    if (/^-?\d+$/.test(imm)) return parseInt(imm, 10);
    if (/^[0-9a-f]+$/i.test(imm)) return parseInt(imm, 16);
    return NaN;
  }
  function getRegVal(rk) { return rk === 'R15' ? 0 : (regs[rk] || 0); }
  function setReg(rk, val) {
    if (rk === 'R15') { regs.R15 = 0; return; } // RF (R15) cableado a 0
    regs[rk] = val & 0xFFFF;
    modifiedRegs.add(rk); highlightedRegs.add(rk);
  }
  function aluOcuns(a, b, op) {
    switch(op) {
      case 'ADD': return (a + b) & 0xFFFF;
      case 'SUB': return (a - b + 65536) & 0xFFFF;
      case 'AND': return a & b;
      case 'XOR': return a ^ b;
      case 'LSH': return (a << b) & 0xFFFF;
      case 'RSH': return (a >>> b) & 0xFFFF;
      default: return a;
    }
  }

  let html = '';
  const explainLines = [];
  let totalMemAccesses = 0;
  let PC = 0;
  const MAX_STEPS = 1000; // prevent infinite loops
  let steps = 0;
  let halted = false;

  // First pass: show label definitions in output
  const labelsByLine = {};
  Object.entries(labels).forEach(([name, lineIdx]) => {
    if (!labelsByLine[lineIdx]) labelsByLine[lineIdx] = [];
    labelsByLine[lineIdx].push(name);
  });

  while (PC < filtered.length && steps < MAX_STEPS && !halted) {
    const currentPC = PC;
    steps++;
    const rawLine = filtered[currentPC];
    const trimmed = (rawLine || '').trim();

    // Show label marker if this line has a label
    if (labelsByLine[currentPC]) {
      labelsByLine[currentPC].forEach(lbl => {
        html += `<div style="font-family:var(--mono);font-size:10px;color:var(--purple);padding:2px 0 2px 4px;border-left:2px solid var(--purple);margin:2px 0;opacity:0.8">▸ ${escHtml(lbl)}:</div>`;
      });
    }

    if (!trimmed || trimmed.startsWith(';')) { PC++; continue; }

    // Strip inline comment
    const ci = trimmed.indexOf(';');
    const clean = ci >= 0 ? trimmed.slice(0, ci).trim() : trimmed;
    if (!clean) { PC++; continue; }

    const tokens = clean.split(/\s+/);
    let op = tokens[0].toUpperCase();
    const args = tokens.slice(1).join(' ').split(',').map(t => t.trim()).filter(Boolean);

    // Aliases
    if (op === 'LD') op = 'LOAD';
    if (op === 'ST') op = 'STORE';
    if (op === 'LSH' || op === 'SHL') op = 'LSH';
    if (op === 'RSH' || op === 'SHR') op = 'RSH';
    // NOTE: MPY/MUL is NOT part of 0CUNS ISA — no alias here

    let msg = '', explain = '', jumped = false, err = null;
    let memAccess = 0;

    try {
      if (op === 'LDA') {
        // lda Rd, imm
        const rd = ocunsReg(args[0]);
        if (!rd) { err = `lda: registro inválido "${args[0] || ''}" (usá R0–R15)`; }
        else {
          const immVal = parseOcunsImm(args[1]);
          if (isNaN(immVal)) { err = `lda: inmediato inválido "${args[1] || ''}"`; }
          else {
            setReg(rd, immVal);
            msg = `PC=${currentPC} │ lda ${rd} ← ${immVal & 0xFFFF}  (Formato II)`;
            explain = `lda: ${rd} = ${immVal & 0xFFFF} (inmediato). El registro recibe una constante directamente.`;
          }
        }
      } else if (op === 'LOAD') {
        const rd = ocunsReg(args[0]);
        if (!rd) { err = `load: registro destino inválido "${args[0] || ''}"`; }
        else {
          const mem_addr = ocunsAddr(args[1]);
          if (!mem_addr) { err = `load: sintaxis inválida. Usá: load Rd, offset(Rs)  ej: load R1, 0(R0)`; }
          else {
            const val = readMem(mem_addr.addr);
            setReg(rd, val);
            totalMemAccesses++;
            memAccess = 1;
            const vname = varAtAddr(mem_addr.addr) || `MEM[${mem_addr.addr}]`;
            msg = `PC=${currentPC} │ load ${rd} ← MEM[${mem_addr.reg}(${getRegVal(mem_addr.reg)})+${mem_addr.offset}=${mem_addr.addr}]=${val}  (${vname})`;
            explain = `load: ${rd} = MEM[${mem_addr.addr}] = ${val}. Modo base+desplazamiento. 1 acceso a memoria.`;
          }
        }
      } else if (op === 'STORE') {
        const rs = ocunsReg(args[0]);
        if (!rs) { err = `store: registro fuente inválido "${args[0] || ''}"`; }
        else {
          const mem_addr = ocunsAddr(args[1]);
          if (!mem_addr) { err = `store: sintaxis inválida. Usá: store Rs, offset(Rd)  ej: store R1, 0(R0)`; }
          else {
            const val = getRegVal(rs);
            writeMem(mem_addr.addr, val);
            modifiedMem.add(mem_addr.addr); highlightedMem.add(mem_addr.addr);
            totalMemAccesses++;
            memAccess = 1;
            const vname = varAtAddr(mem_addr.addr) || `MEM[${mem_addr.addr}]`;
            msg = `PC=${currentPC} │ store MEM[${mem_addr.addr}](${vname}) ← ${rs}=${val}`;
            explain = `store: MEM[${mem_addr.addr}] = ${rs} = ${val}. Escribe en memoria. 1 acceso a memoria.`;
          }
        }
      } else if (['ADD','SUB','AND','XOR','LSH','RSH'].includes(op)) {
        const rd = ocunsReg(args[0]), rs = ocunsReg(args[1]), rt = ocunsReg(args[2]);
        if (!rd || !rs || !rt) { err = `${op.toLowerCase()}: se necesitan 3 registros (R0–R15): ${op.toLowerCase()} Rd, Rs, Rt`; }
        else {
          const v1 = getRegVal(rs), v2 = getRegVal(rt);
          const res = aluOcuns(v1, v2, op);
          setReg(rd, res);
          const symOp = {ADD:'+',SUB:'−',AND:'AND',XOR:'XOR',LSH:'<<',RSH:'>>'}[op];
          msg = `PC=${currentPC} │ ${op.toLowerCase()} ${rd} ← ${rs}(${v1}) ${symOp} ${rt}(${v2}) = ${res}`;
          explain = `${op.toLowerCase()}: R[${rd}] = ${v1} ${symOp} ${v2} = ${res}. ALU Formato I — 0 accesos a memoria.`;
        }
      } else if (op === 'INC') {
        const rd = ocunsReg(args[0]);
        if (!rd) { err = `inc: registro inválido`; }
        else {
          const prev = getRegVal(rd);
          const res = (prev + 1) & 0xFFFF;
          setReg(rd, res);
          msg = `PC=${currentPC} │ inc ${rd} = ${prev} + 1 = ${res}  (Formato III)`;
          explain = `inc: ${rd}++ = ${res}. Formato III, solo opcode + destino.`;
        }
      } else if (op === 'DEC') {
        const rd = ocunsReg(args[0]);
        if (!rd) { err = `dec: registro inválido`; }
        else {
          const prev = getRegVal(rd);
          const res = (prev - 1 + 65536) & 0xFFFF;
          setReg(rd, res);
          msg = `PC=${currentPC} │ dec ${rd} = ${prev} − 1 = ${res}  (Formato III)`;
          explain = `dec: ${rd}-- = ${res}. Formato III.`;
        }
      } else if (op === 'JZ') {
        // jz Rd, label_or_offset
        const rd = ocunsReg(args[0]);
        const target = args[1] !== undefined ? resolveTarget(args[1], currentPC) : null;
        if (!rd) { err = `jz: registro inválido "${args[0] || ''}"`; }
        else if (target === null || isNaN(target)) { err = `jz: etiqueta/destino "${args[1] || ''}" no encontrado`; }
        else {
          const val = getRegVal(rd);
          const taken = val === 0;
          if (taken) { PC = target; jumped = true; }
          msg = `PC=${currentPC} │ jz ${rd}=${val}: ${taken ? `== 0 → salto a "${args[1]}" (línea ${target})` : `≠ 0 → sin salto, continúa en PC=${currentPC+1}`}`;
          explain = `jz: si ${rd}==0 salta. ${rd}=${val} → salto ${taken?'TOMADO':'no tomado'}.`;
        }
      } else if (op === 'JG') {
        // jg Rd, label_or_offset (signed 16-bit > 0)
        const rd = ocunsReg(args[0]);
        const target = args[1] !== undefined ? resolveTarget(args[1], currentPC) : null;
        if (!rd) { err = `jg: registro inválido "${args[0] || ''}"`; }
        else if (target === null || isNaN(target)) { err = `jg: etiqueta/destino "${args[1] || ''}" no encontrado`; }
        else {
          const val = getRegVal(rd);
          const signedVal = toSigned16(val);
          const taken = signedVal > 0;
          if (taken) { PC = target; jumped = true; }
          msg = `PC=${currentPC} │ jg ${rd}=${signedVal}: ${taken ? `> 0 → salto a "${args[1]}" (línea ${target})` : `≤ 0 → sin salto, continúa en PC=${currentPC+1}`}`;
          explain = `jg: si ${rd}>0 salta. ${rd}=${signedVal} → salto ${taken?'TOMADO':'no tomado'}.`;
        }
      } else if (op === 'JMP') {
        // jmp Rd  — salto incondicional al valor en Rd (como dirección de retorno)
        const rd = ocunsReg(args[0]);
        if (!rd) { err = `jmp: registro inválido`; }
        else {
          const target = getRegVal(rd);
          msg = `PC=${currentPC} │ jmp ${rd} → PC = ${rd}=${target}  (retorno/salto incondicional)`;
          explain = `jmp: PC ← R[${rd}] = ${target}. Salto incondicional por registro (típico retorno de subrutina).`;
          PC = target; jumped = true;
        }
      } else if (op === 'CALL') {
        // call Rd, label — guarda PC+1 en Rd, salta a label
        const rd = ocunsReg(args[0]);
        if (!rd) { err = `call: registro de retorno inválido`; }
        else {
          const target = args[1] !== undefined ? resolveTarget(args[1], currentPC) : null;
          if (target === null || isNaN(target)) { err = `call: etiqueta/destino "${args[1] || ''}" no encontrado`; }
          else {
            const retAddr = currentPC + 1;
            setReg(rd, retAddr);
            msg = `PC=${currentPC} │ call ${rd} ← ${retAddr} (retorno), PC → "${args[1]}" (línea ${target})`;
            explain = `call: guarda dirección de retorno ${retAddr} en ${rd}, salta a "${args[1]}". Como una llamada a función.`;
            PC = target; jumped = true;
          }
        }
      } else if (op === 'HLT') {
        msg = `PC=${currentPC} │ hlt — CPU detenida ✓`;
        explain = `hlt: detiene la ejecución. Formato III, opcode=F.`;
        halted = true;
      } else {
        err = `Instrucción desconocida: "${op}". Las 16 ops de 0CUNS son — F-I: add sub and xor lsh rsh load store · F-II: lda jz jg call · F-III: jmp inc dec hlt. (mpy/mul/div NO existen en 0CUNS)`;
      }
    } catch(e) {
      err = `Error interno: ${e.message}`;
    }

    const memTag = memAccess > 0
      ? `<span style="font-family:var(--mono);font-size:9px;padding:1px 6px;border-radius:6px;background:rgba(255,166,87,0.18);border:1px solid rgba(255,166,87,0.45);color:var(--orange);margin-left:6px">🔁 ${memAccess} MEM</span>`
      : '';

    const pcTag = `<span style="font-family:var(--mono);font-size:9px;padding:1px 5px;border-radius:4px;background:rgba(88,166,255,0.1);border:1px solid rgba(88,166,255,0.25);color:var(--cyan);margin-right:4px">PC${currentPC}</span>`;

    if (err) {
      html += outLine(`<span style="color:var(--pink)">${steps}</span>`, `<span class="msg err">✗ ${escHtml(err)}</span>`);
      html += outLine('', `<span class="msg" style="color:var(--text3)">  → ${escHtml(clean)}</span>`);
      break;
    } else if (msg) {
      html += outLine(pcTag, `<span class="msg ok">✓</span> <span class="msg">${escHtml(msg)}</span>${memTag}`);
      if (explain) explainLines.push({n:steps, text:explain, instr:clean, memAccess});
    }

    if (!jumped) PC++;

    // Safety: detect infinite loop
    if (steps >= MAX_STEPS) {
      html += `<div style="font-family:var(--mono);font-size:11px;padding:8px 12px;margin:8px 0;background:rgba(247,129,102,0.08);border:1px solid rgba(247,129,102,0.3);border-radius:6px;color:var(--pink)">⚠ Límite de ${MAX_STEPS} pasos alcanzado — posible loop infinito. Verificá las condiciones de salto.</div>`;
    }
  }

  if (!halted && steps < MAX_STEPS) {
    html += `<div style="font-family:var(--mono);font-size:10px;color:var(--text3);padding:4px 0">— fin de programa (sin HLT explícito) —</div>`;
  }

  const totalStepsTag = `<div style="font-family:var(--mono);font-size:10px;padding:6px 12px;margin-bottom:8px;border-radius:6px;background:rgba(88,166,255,0.07);border:1px solid rgba(88,166,255,0.2);color:var(--cyan);display:flex;gap:16px">
    <span>📍 Pasos ejecutados: <strong>${steps}</strong></span>
    <span>·</span>
    <span>🔁 Accesos a memoria: <strong>${totalMemAccesses}</strong></span>
    ${Object.keys(labels).length > 0 ? `<span>·</span><span>🏷 Etiquetas: <strong>${Object.keys(labels).join(', ')}</strong></span>` : ''}
  </div>`;

  finalizeSandboxOutput(html, explainLines, [], totalMemAccesses, 0, filtered, { summaryHtml: totalStepsTag });

  // Print assembled binary to console
  printOcunsBinary(rawLines);
}

// ══════════════════════════════════════════════════════════
// 0CUNS BINARY ASSEMBLER
// Encodes each instruction into its 16-bit binary representation
// and prints it to the browser console.
//
// Instruction formats:
//   Format I  (opcode 0-7):  [op:4][d:4][s:4][t:4]
//   Format II (opcode 8-B):  [op:4][d:4][addr:8]
//   Format III(opcode C-F):  [op:4][d:4][0000:8]
// ══════════════════════════════════════════════════════════
function printOcunsBinary(rawLines) {
  // Opcode table — exactly the 16 ops from the ISA
  const OPCODES = {
    ADD:  0x0, SUB:  0x1, AND:  0x2, XOR:  0x3,
    LSH:  0x4, RSH:  0x5, LOAD: 0x6, STORE:0x7,
    LDA:  0x8, JZ:   0x9, JG:   0xA, CALL: 0xB,
    JMP:  0xC, INC:  0xD, DEC:  0xE, HLT:  0xF,
  };

  // Normalize register token → number 0-15
  function regNum(tok) {
    if (!tok) return 0;
    const m = tok.trim().replace(',','').match(/^[Rr](\d+)$/);
    return m ? (parseInt(m[1], 10) & 0xF) : 0;
  }

  // Parse offset(Rs) → { offset, reg }
  function parseDisp(tok) {
    const m = (tok||'').trim().match(/^(-?\d+|0x[0-9a-f]+)\([Rr](\d+)\)$/i);
    if (!m) return null;
    const off = parseInt(m[1], /^0x/i.test(m[1]) ? 16 : 10);
    return { offset: off & 0xFF, reg: parseInt(m[2], 10) & 0xF };
  }

  // First pass: build label→line map (counting only instruction lines)
  const { labels, filtered } = buildLabelMap(rawLines);

  // Second pass: encode instructions
  const instructions = [];
  filtered.forEach((raw, lineIdx) => {
    const trimmed = (raw || '').trim();
    if (!trimmed || trimmed.startsWith(';')) return;
    const ci = trimmed.indexOf(';');
    const clean = ci >= 0 ? trimmed.slice(0, ci).trim() : trimmed;
    if (!clean) return;

    const tokens = clean.split(/\s+/);
    let op = tokens[0].toUpperCase();
    // Normalize aliases
    if (op === 'LD')  op = 'LOAD';
    if (op === 'ST')  op = 'STORE';
    if (op === 'SHL' || op === 'LSH') op = 'LSH';
    if (op === 'SHR' || op === 'RSH') op = 'RSH';

    const args = tokens.slice(1).join(' ').split(',').map(t => t.trim()).filter(Boolean);
    const opcode = OPCODES[op];

    if (opcode === undefined) {
      instructions.push({ line: lineIdx, src: clean, word: null, err: `opcode desconocido: ${op}` });
      return;
    }

    let word = null;

    // Format I: ADD SUB AND XOR LSH RSH LOAD STORE (opcodes 0-7)
    if (opcode <= 0x7) {
      if (op === 'LOAD') {
        // load Rd, offset(Rs)  →  [6][d][s][offset_lo4]  — offset encoded in t field (low 4 bits)
        const d = regNum(args[0]);
        const disp = parseDisp(args[1]);
        const s = disp ? disp.reg : 0;
        const t = disp ? (disp.offset & 0xF) : 0;
        word = ((opcode & 0xF) << 12) | ((d & 0xF) << 8) | ((s & 0xF) << 4) | (t & 0xF);
      } else if (op === 'STORE') {
        // store Rs, offset(Rd)  →  [7][d][s][offset_lo4]
        const s = regNum(args[0]);
        const disp = parseDisp(args[1]);
        const d = disp ? disp.reg : 0;
        const t = disp ? (disp.offset & 0xF) : 0;
        word = ((opcode & 0xF) << 12) | ((d & 0xF) << 8) | ((s & 0xF) << 4) | (t & 0xF);
      } else {
        // ALU: op Rd, Rs, Rt  →  [op][d][s][t]
        const d = regNum(args[0]);
        const s = regNum(args[1]);
        const t = regNum(args[2]);
        word = ((opcode & 0xF) << 12) | ((d & 0xF) << 8) | ((s & 0xF) << 4) | (t & 0xF);
      }
    }
    // Format II: LDA JZ JG CALL (opcodes 8-B)
    else if (opcode <= 0xB) {
      const d = regNum(args[0]);
      let addr = 0;
      const addrTok = args[1] || '0';
      if (labels[addrTok.toLowerCase()] !== undefined) {
        addr = labels[addrTok.toLowerCase()] & 0xFF;
      } else if (/^0x/i.test(addrTok)) {
        addr = parseInt(addrTok, 16) & 0xFF;
      } else {
        addr = (parseInt(addrTok) || 0) & 0xFF;
      }
      word = ((opcode & 0xF) << 12) | ((d & 0xF) << 8) | (addr & 0xFF);
    }
    // Format III: JMP INC DEC HLT (opcodes C-F)
    else {
      const d = op === 'HLT' ? 0 : regNum(args[0]);
      word = ((opcode & 0xF) << 12) | ((d & 0xF) << 8);
    }

    instructions.push({ line: lineIdx, src: clean, word });
  });

  // Print to console
  console.group('%c🔢 0CUNS — Código ensamblado (binario)', 'color:#58a6ff;font-weight:bold;font-size:13px');
  console.log('%cFormato: [opcode:4][d:4][s/addr_hi:4][t/addr_lo:4]  (16 bits)', 'color:#8b949e;font-size:11px');
  console.log('%c────────────────────────────────────────────────────────────', 'color:#30363d');

  instructions.forEach(({ src, word, err }, i) => {
    const addr = i.toString(16).toUpperCase().padStart(2, '0');
    if (err || word === null) {
      console.log(`%c[${addr}]  ${src.padEnd(28)}  ✗ ${err||'error de codificación'}`, 'color:#f85149');
    } else {
      const bin = word.toString(2).padStart(16, '0');
      const hex = word.toString(16).toUpperCase().padStart(4, '0');
      const b0 = bin.slice(0,4), b1 = bin.slice(4,8), b2 = bin.slice(8,12), b3 = bin.slice(12,16);
      console.log(
        `%c[${addr}]  %c${src.padEnd(28)}%c  ${b0} ${b1} ${b2} ${b3}  %c(0x${hex})`,
        'color:#8b949e',
        'color:#e3b341',
        'color:#3fb950;font-family:monospace',
        'color:#8b949e'
      );
    }
  });

  const validWords = instructions.filter(i => i.word !== null).map(i => i.word);
  if (validWords.length > 0) {
    console.log('%c────────────────────────────────────────────────────────────', 'color:#30363d');
    console.log(`%c📦 ${validWords.length} instrucciones | Memoria de programa: ${validWords.length * 2} bytes`, 'color:#8b949e;font-size:11px');
    const hexDump = validWords.map((w,i) =>
      `${i.toString(16).toUpperCase().padStart(2,'0')}: ${w.toString(16).toUpperCase().padStart(4,'0')}`
    ).join('  ');
    console.log('%cHex dump: ' + hexDump, 'color:#a5d6ff;font-family:monospace;font-size:11px');
  }
  console.groupEnd();
}

function finalizeSandboxOutput(html, explainLines, mathLines, totalMemAccesses, maxStackDepth, rawLines, options = {}) {
  const lines = (rawLines || []).map(line => {
    const ci = String(line).indexOf(';');
    return (ci >= 0 ? String(line).slice(0, ci) : String(line)).trim();
  }).filter(Boolean);
  const outputEl = document.getElementById('output-exec');
  const summaryHtml = options.summaryHtml || `<div style="font-family:var(--mono);font-size:10px;padding:6px 12px;margin-bottom:8px;border-radius:6px;background:rgba(88,166,255,0.07);border:1px solid rgba(88,166,255,0.2);color:var(--cyan);display:flex;gap:16px">
    <span>Pasos ejecutados: <strong>${lines.length}</strong></span>
    <span>·</span>
    <span>Accesos a memoria: <strong>${totalMemAccesses}</strong></span>
  </div>`;
  outputEl.innerHTML = summaryHtml + (html || '<div class="output-line"><span class="msg" style="color:var(--text3)">Sin instrucciones.</span></div>');

  // For 0-dir: show a max stack depth summary at the top
  if (currentArch === 'addr0' && maxStackDepth > 0 && html) {
    const depthSummary = `<div style="font-family:var(--mono);font-size:10px;padding:6px 12px;margin-bottom:8px;border-radius:6px;background:rgba(247,129,102,0.08);border:1px solid rgba(247,129,102,0.3);color:var(--pink);display:flex;gap:12px;align-items:center">
      <span>📚 Profundidad máxima de pila alcanzada: <strong>${maxStackDepth}</strong></span>
      <span style="color:var(--text3)">·</span>
      <span style="color:var(--text3)">prof=N aparece al final de cada instrucción</span>
    </div>`;
    outputEl.innerHTML = depthSummary + outputEl.innerHTML;
  }

  // Render explain tab — with memory access indicator per line
  const explEl = document.getElementById('output-explain');
  explEl.innerHTML = explainLines.map(l => {
    const memBadge = l.memAccess > 0
      ? `<span style="font-family:var(--mono);font-size:9px;padding:1px 6px;border-radius:6px;background:rgba(255,166,87,0.15);border:1px solid rgba(255,166,87,0.4);color:var(--orange);margin-left:6px">🔁 ${l.memAccess} acceso${l.memAccess>1?'s':''} MEM</span>`
      : `<span style="font-family:var(--mono);font-size:9px;padding:1px 6px;border-radius:6px;background:rgba(63,185,80,0.1);border:1px solid rgba(63,185,80,0.3);color:var(--green);margin-left:6px">sin MEM</span>`;
    return `<div class="output-line" style="flex-direction:column;align-items:flex-start;margin-bottom:10px">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
        <span style="font-family:var(--mono);font-size:9px;color:var(--text3)">L${l.n}</span>
        <code style="font-family:var(--mono);font-size:11px;color:var(--cyan);background:rgba(88,166,255,0.08);padding:2px 8px;border-radius:3px">${escHtml(l.instr)}</code>
        ${memBadge}
      </div>
      <span class="msg explain">${escHtml(l.text)}</span>
    </div>`;
  }).join('') || '<div class="output-line"><span class="msg" style="color:var(--text3)">Ejecutá código para ver la explicación.</span></div>';

  // ── SYMBOLIC MATH ANALYSIS ──
  const mathEl = document.getElementById('output-math');
  const analysis = analyzeProgram(lines);
  const def = ARCH_DEFS[currentArch];
  const isStack = !!def.stackBased;

  let mathHtml = `
    <div style="font-family:var(--mono);font-size:10px;color:var(--text3);margin-bottom:14px;display:flex;align-items:center;gap:8px">
      <span style="background:${def.color}18;border:1px solid ${def.color}44;color:${def.color};padding:2px 8px;border-radius:4px;font-weight:700">${def.name}</span>
      Análisis simbólico automático
      ${totalMemAccesses > 0 ? `<span style="margin-left:auto;background:rgba(255,166,87,0.12);border:1px solid rgba(255,166,87,0.4);color:var(--orange);padding:2px 10px;border-radius:10px;font-weight:700">🔁 ${totalMemAccesses} acceso${totalMemAccesses!==1?'s':''} MEM</span>` : ''}
    </div>`;

  // ── 0-dir: stack trace ──
  if (isStack && analysis.stackTrace && analysis.stackTrace.length > 0) {
    mathHtml += `
      <div style="font-family:var(--mono);font-size:9px;letter-spacing:2px;color:var(--text3);text-transform:uppercase;margin-bottom:8px">
        Traza de pila — estado simbólico paso a paso
      </div>
      <div style="margin-bottom:16px;display:flex;flex-direction:column;gap:4px">`;
    analysis.stackTrace.forEach((step, i) => {
      mathHtml += `
        <div style="display:grid;grid-template-columns:auto 130px 1fr;gap:8px;align-items:center;background:var(--bg2);border:1px solid var(--border);border-radius:5px;padding:5px 10px">
          <span style="font-family:var(--mono);font-size:9px;color:var(--text3);width:14px;text-align:right">${i+1}</span>
          <code style="font-family:var(--mono);font-size:10px;color:var(--cyan)">${escHtml(step.instr)}</code>
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-family:var(--mono);font-size:11px;color:var(--yellow)">${escHtml(step.desc)}</span>
            <span style="font-family:var(--mono);font-size:9px;color:var(--text3);margin-left:auto;white-space:nowrap">pila: ${escHtml(step.stackStr)}</span>
          </div>
        </div>`;
    });
    mathHtml += `</div>`;
  }

  // ── non-stack: register trace ──
  if (!isStack && analysis.ops.length > 0) {
    mathHtml += `<div style="margin-bottom:16px">
      <div style="font-family:var(--mono);font-size:9px;letter-spacing:2px;color:var(--text3);text-transform:uppercase;margin-bottom:8px">Traza simbólica paso a paso</div>`;
    analysis.ops.forEach((op, i) => {
      mathHtml += `<div style="display:flex;align-items:center;gap:8px;margin-bottom:5px">
        <span style="font-family:var(--mono);font-size:9px;color:var(--text3);width:20px;text-align:right">${i+1}</span>
        <div style="font-family:var(--mono);font-size:12px;color:var(--yellow);background:var(--bg2);border:1px solid var(--border);border-radius:4px;padding:5px 12px;flex:1">${escHtml(op)}</div>
      </div>`;
    });
    mathHtml += `</div>`;
  }

  // ── Final result(s): what the program computes ──
  if (analysis.memWrites.length > 0) {
    mathHtml += `<div style="margin-bottom:16px">
      <div style="font-family:var(--mono);font-size:9px;letter-spacing:2px;color:var(--text3);text-transform:uppercase;margin-bottom:8px">Lo que el programa calcula</div>`;
    analysis.memWrites.forEach(w => {
      const hint = detectPatternPublic(w.sym);
      mathHtml += `
        <div style="background:rgba(63,185,80,0.06);border:1px solid rgba(63,185,80,0.3);border-radius:8px;padding:14px 18px;margin-bottom:8px">
          <div style="font-family:var(--mono);font-size:17px;font-weight:700;color:var(--green);margin-bottom:6px">${escHtml(w.varName)} = ${escHtml(w.sym)}</div>
          <div style="font-family:var(--mono);font-size:11px;color:var(--text3);margin-bottom:${hint?'6':'0'}px">con los valores actuales → <span style="color:var(--cyan)">${escHtml(w.varName)} = ${w.num}</span></div>
          ${hint ? `<div style="font-size:12px;color:var(--purple);background:rgba(188,140,255,0.08);border:1px solid rgba(188,140,255,0.25);border-radius:5px;padding:5px 10px">🔎 Patrón detectado: <strong>${escHtml(hint)}</strong></div>` : ''}
        </div>`;
    });
    mathHtml += `</div>`;
  }

  // ── Variable roles section ──
  const varRoles = {};
  Object.entries(vars).forEach(([name, addr]) => {
    const val = readMem(addr);
    const sym = analysis.symRegs ? Object.entries(analysis.symRegs||{}).find(([,s])=>s===name)?.[0] : null;
    const writtenTo = analysis.memWrites?.some(w => w.varName === name);
    const readFromOps = analysis.ops?.some(o => o.includes(name));
    varRoles[name] = {
      addr: `0x${addr.toString(16).toUpperCase().padStart(2,'0')}`,
      val,
      isResult: writtenTo,
      isInput: readFromOps && !writtenTo,
      isInputResult: readFromOps && writtenTo,
    };
  });
  const varEntries = Object.entries(varRoles);
  if (varEntries.length > 0 && analysis.ops?.length > 0) {
    mathHtml += `<div style="margin-bottom:16px">
      <div style="font-family:var(--mono);font-size:9px;letter-spacing:2px;color:var(--text3);text-transform:uppercase;margin-bottom:8px">Rol de cada variable en el programa</div>
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px">`;
    varEntries.forEach(([name, info]) => {
      const role = info.isResult ? 'RESULTADO' : info.isInputResult ? 'ENTRADA/SALIDA' : 'ENTRADA';
      const roleColor = info.isResult ? 'var(--green)' : info.isInputResult ? 'var(--yellow)' : 'var(--cyan)';
      const roleBg = info.isResult ? 'rgba(63,185,80,0.07)' : info.isInputResult ? 'rgba(227,179,65,0.07)' : 'rgba(88,166,255,0.07)';
      const roleBorder = info.isResult ? 'rgba(63,185,80,0.25)' : info.isInputResult ? 'rgba(227,179,65,0.25)' : 'rgba(88,166,255,0.25)';
      mathHtml += `<div style="background:${roleBg};border:1px solid ${roleBorder};border-radius:6px;padding:8px 12px">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
          <span style="font-family:var(--mono);font-size:13px;font-weight:700;color:var(--orange)">${escHtml(name)}</span>
          <span style="font-family:var(--mono);font-size:8px;font-weight:700;padding:1px 6px;border-radius:8px;border:1px solid ${roleBorder};color:${roleColor};background:${roleBg}">${role}</span>
        </div>
        <div style="font-family:var(--mono);font-size:10px;color:var(--text3)">dir: ${info.addr} · valor: <span style="color:var(--yellow)">${info.val}</span></div>
      </div>`;
    });
    mathHtml += `</div></div>`;
  }


  // ── Register state (non-stack only) ──
  if (!isStack) {
    const nonTrivialRegs = Object.entries(analysis.symRegs).filter(([r,s]) => s !== '0' && s !== r);
    if (nonTrivialRegs.length > 0) {
      mathHtml += `<div>
        <div style="font-family:var(--mono);font-size:9px;letter-spacing:2px;color:var(--text3);text-transform:uppercase;margin-bottom:8px">Estado simbólico de registros al finalizar</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">`;
      nonTrivialRegs.forEach(([reg, sym]) => {
        mathHtml += `<div style="font-family:var(--mono);font-size:11px;background:var(--bg2);border:1px solid var(--border);border-radius:4px;padding:4px 8px;display:flex;gap:6px">
          <span style="color:var(--cyan);font-weight:700">${reg}</span>
          <span style="color:var(--text3)">=</span>
          <span style="color:var(--yellow)">${escHtml(sym)}</span>
          <span style="color:var(--text3);margin-left:auto">(${analysis.numRegs[reg]})</span>
        </div>`;
      });
      mathHtml += `</div></div>`;
    }
  }

  const hasContent = (isStack ? analysis.stackTrace?.length : analysis.ops.length) > 0;
  if (!hasContent) {
    mathHtml += `<div class="output-line"><span class="msg" style="color:var(--text3)">Ejecutá código para ver el análisis matemático.</span></div>`;
  }

  mathEl.innerHTML = mathHtml;

  renderRegs(); renderMemGrid(); renderVarBindings();
  switchOut(currentOutTab);
}

async function explainWithAI() {
  const code = document.getElementById('code-editor').value.trim();
  if (!code) return;

  switchOut('explain');
  const explEl = document.getElementById('output-explain');
  const status = document.getElementById('ai-status');

  status.innerHTML = `<div class="ai-loading"><div class="spinner"></div> IA explicando...</div>`;
  explEl.innerHTML = `<div class="output-line"><span class="ai-loading"><div class="spinner"></div><span class="msg" style="color:var(--purple)">Analizando con IA...</span></span></div>`;

  // Get current state context
  const varCtx = Object.entries(vars).map(([k,a]) => `${k}=MEM[0x${a.toString(16).toUpperCase()}]=${readMem(a)}`).join(', ');

  const archDescriptions = {
    risc: 'Load/Store: solo LOAD/STORE acceden a memoria, ALU solo entre registros',
    cisc: 'CISC: instrucciones complejas, ALU puede operar con memoria directamente',
    addr0: '0-dir (Pila): sin operandos explícitos en ALU, PUSH/POP mueven datos, stack implícita',
    addr1: '1-dir (Acumulador): ACC es siempre destino/fuente implícito, 1 operando explícito',
    addr1_5: '1.5-dir: destino explícito pero destructivo (Rd = Rd OP src)',
    addr2: '2-dir: dos operandos explícitos, destino sobrescrito',
    addr3: '3-dir: tres operandos independientes',
    ocuns: '0CUNS: ISA educativa de 16 bits. lda Rd,imm para cargar constantes; load Rd,offset(Rs) y store Rs,offset(Rd) para memoria; add/sub/and/xor/lsh/rsh Rd,Rs,Rt para ALU (Formato I: 4 campos de 4 bits); inc/dec/hlt Formato III; jz/jg/call Formato II',
  };
  const prompt = `Sos un profesor de Organización de Computadoras explicando instrucciones de ensamblador de forma clara y didáctica en español.

El alumno está usando arquitectura ${currentArch.toUpperCase()} (${archDescriptions[currentArch] || currentArch}).

El alumno escribió este código ensamblador:
\`\`\`
${code}
\`\`\`

Estado actual de memoria: ${varCtx}
Registros CPU iniciales: R0-R7 = 0

Equivalencias de mnemonics aceptadas en este simulador:
- ld / LOAD = cargar desde memoria (con offset(Rs)), LDA = cargar inmediato
- st / STORE = guardar en memoria
- lsh / shl = shift lógico izquierda, rsh / shr = shift lógico derecha
- add / ADD = suma
- Mayúsculas y minúsculas son equivalentes
- NOTA: 0CUNS NO tiene instrucción mpy/mul; la multiplicación se implementa con lsh + add

Para cada instrucción, explicá:
1. Qué modo de direccionamiento usa (registro, inmediato, directo, indirecto por registro, desplazamiento, base+índice, auto-incremento, etc.)
2. Qué hace matemáticamente (con los valores concretos de las variables)
3. Qué pasa en la CPU y memoria — incluyendo cuántos accesos a memoria genera esta instrucción
4. Si hay errores de arquitectura ${currentArch.toUpperCase()} (ej. en RISC no se puede hacer ADD con acceso directo a memoria)
5. Para arquitectura 0-dir (pila): indicá la profundidad de pila antes y después de cada instrucción

Finalmente, mostrá: (a) la expresión matemática completa equivalente al programa (ej: c = a + b), y (b) el TOTAL de accesos a memoria del programa completo.
Usá formato simple, claro, con ejemplos concretos. Máximo 350 palabras.`;

  try {
    const resp = await fetch('https://api.anthropic.com/v1/messages', {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1000,
        messages: [{ role:'user', content: prompt }]
      })
    });
    const data = await resp.json();
    const text = data.content?.map(c=>c.text||'').join('') || 'Sin respuesta.';

    // Render nicely
    const paras = text.split('\n').filter(l=>l.trim());
    explEl.innerHTML = paras.map(p => {
      const line = p.trim();
      if (!line) return '';
      if (line.startsWith('##') || line.startsWith('**')) {
        return `<div style="color:var(--cyan);font-weight:600;font-size:12px;margin:10px 0 4px;font-family:var(--mono)">${escHtml(line.replace(/[*#]/g,'').trim())}</div>`;
      }
      if (line.match(/^\d+\./)) {
        return `<div style="color:var(--text2);font-size:12px;padding:3px 0;border-left:2px solid var(--border);padding-left:10px;margin:3px 0">${escHtml(line)}</div>`;
      }
      return `<div class="output-line" style="margin-bottom:4px"><span class="msg explain">${escHtml(line)}</span></div>`;
    }).join('');
  } catch(e) {
    explEl.innerHTML = `<div class="output-line"><span class="msg err">Error de IA: ${e.message}</span></div>`;
  }
  status.innerHTML = '';
}

function clearEditor() {
  document.getElementById('code-editor').value = '';
  updateLineNums();
  document.getElementById('output-exec').innerHTML = '';
  document.getElementById('output-explain').innerHTML = '';
  document.getElementById('output-math').innerHTML = '';
  switchOut('exec');
  document.getElementById('mem-access-counter').style.display = 'none';
}

// ══════════════════════════════════════════════════════════
// PRESETS SYSTEM
// ══════════════════════════════════════════════════════════

const PRESETS = {
  ocuns: [
    {
      label: '0CUNS — Programa A del Parcial (traza completa)',
      code: `; 0CUNS — PROGRAMA A del 2do Parcial
; RF está cableado a 0. FF h es I/O.
; Entrada por teclado: 03h (en RB = R2)
; Convención: RA=R0, RB=R1, R0=R3 (R0 del programa = RF=0)
; Simulación: a=RA=0x10, b=RB=0x12, c=0x14

; LDA RB, FF    → cargamos valor de entrada = 3 directamente en R1
lda   R1, 3          ; R1 = RB = 3 (valor leído del teclado)
; LOAD RA, 0(RB) → RA = MEM[RB+0] = MEM[3]
; (En OCUNS real: LOAD RA, O(RB))
lda   R0, 16         ; R0 = dir base
load  R3, 0(R0)      ; R3 = RA = MEM[16] = a

; Pseudocódigo 1: if (0 < RB && RB <= 15) RB = 4 * RB; else RB = RB / 4
; if (0 < 3 && 3 <= 15) => TRUE => RB = 4 * 3 = 12

; RB <= 15? => sub R4, RB, 15 => si R4 <= 0 => jz/jg
; Verificamos 0 < RB: RB > 0, si RB=0 saltamos al else
lda   R5, 0
; sub R4, R1, R5: R4 = RB - 0 = RB
; (si R4 <= 0, RB <= 0 => else)

; RB <= 15? usamos: R6 = 15 - RB; si R6 < 0 => RB > 15 => else
lda   R6, 15
sub   R6, R6, R1     ; R6 = 15 - RB = 15 - 3 = 12

; Rama IF tomada (RB=3, 0<3<=15): RB = 4 * RB
lda   R7, 4
add   R2, R1, R1     ; R2 = 2*RB = 6
add   R1, R2, R2     ; R1 = 4*RB = 12  (RB = 12)

; Guardar RB en 0x12
store R1, 2(R0)      ; MEM[18] = 12

; HLT
hlt`
    },
    {
      label: '0CUNS — Suma básica: c = a + b',
      code: `; 0CUNS: c = a + b  (ejemplo fundamental)
; Variables en memoria:  a@0x10=8, b@0x12=5, c@0x14=?
; Registros: R0=base, R2=a, R3=b, R4=resultado

lda   R0, 16         ; R0 = 0x10 = 16 (dirección base)
load  R2, 0(R0)      ; R2 = MEM[R0+0] = MEM[16] = a = 8
load  R3, 2(R0)      ; R3 = MEM[R0+2] = MEM[18] = b = 5
add   R4, R2, R3     ; R4 = R2 + R3 = a + b = 13
store R4, 4(R0)      ; MEM[R0+4] = MEM[20] = R4 → c = 13
hlt                  ; CPU detenida`
    },
    {
      label: '0CUNS — Resta: c = a - b',
      code: `; 0CUNS: c = a - b
; a=8, b=5 → c = 3

lda   R0, 16         ; R0 = dirección base 0x10
load  R2, 0(R0)      ; R2 = a = 8
load  R3, 2(R0)      ; R3 = b = 5
sub   R4, R2, R3     ; R4 = a - b = 3
store R4, 4(R0)      ; c = 3
hlt`
    },
    {
      label: '0CUNS — AND lógico: c = a AND b',
      code: `; 0CUNS: c = a AND b  (bits en común)
; a=8 (1000b), b=5 (0101b) → a AND b = 0 (0000b)

lda   R0, 16
load  R2, 0(R0)      ; R2 = a = 8   = 0b00001000
load  R3, 2(R0)      ; R3 = b = 5   = 0b00000101
and   R4, R2, R3     ; R4 = a AND b = 0b00000000 = 0
store R4, 4(R0)      ; c = 0
hlt`
    },
    {
      label: '0CUNS — XOR: c = a XOR b',
      code: `; 0CUNS: c = a XOR b  (bits distintos)
; a=8 (1000b), b=5 (0101b) → XOR = 13 (1101b)

lda   R0, 16
load  R2, 0(R0)      ; R2 = a = 8 = 0b1000
load  R3, 2(R0)      ; R3 = b = 5 = 0b0101
xor   R4, R2, R3     ; R4 = a XOR b = 0b1101 = 13
store R4, 4(R0)      ; c = 13
hlt`
    },
    {
      label: '0CUNS — Shift izquierda (x4): c = a LSH 2',
      code: `; 0CUNS: c = a << 2  (equivale a a * 4)
; lsh = logical shift left
; a=8 → a<<2 = 32

lda   R0, 16
load  R2, 0(R0)      ; R2 = a = 8
lda   R3, 2          ; R3 = 2 (el shift amount)
lsh   R4, R2, R3     ; R4 = a << 2 = 8 * 4 = 32
store R4, 4(R0)      ; c = 32
hlt`
    },
    {
      label: '0CUNS — Shift derecha (÷4): c = a RSH 2',
      code: `; 0CUNS: c = a >> 2  (división entera por 4)
; rsh = logical shift right
; a=8 → a>>2 = 2

lda   R0, 16
load  R2, 0(R0)      ; R2 = a = 8
lda   R3, 2          ; R3 = 2
rsh   R4, R2, R3     ; R4 = a >> 2 = 8 / 4 = 2
store R4, 4(R0)      ; c = 2
hlt`
    },
    {
      label: '0CUNS — LSH: multiplicar por 8 (a × 8 = a << 3)',
      code: `; 0CUNS: c = a * 8  usando lsh (shift izquierda 3 posiciones)
; En 0CUNS NO existe mpy/mul. La multiplicación por potencias de 2
; se implementa con lsh.  a * 2^n = a << n
; a=8 → a<<3 = 64

lda   R0, 16         ; R0 = dirección base 0x10
load  R2, 0(R0)      ; R2 = a = 8
lda   R3, 3          ; R3 = 3 (shift amount: 2^3 = 8)
lsh   R4, R2, R3     ; R4 = a << 3 = 8 × 8 = 64
store R4, 4(R0)      ; c = 64
hlt`
    },
    {
      label: '0CUNS — Multiplicar por constante: c = a × 5',
      code: `; 0CUNS: c = a × 5  (sin mpy — se descompone: 5 = 4 + 1)
; a × 5 = (a << 2) + a
; a=8 → 32 + 8 = 40

lda   R0, 16         ; R0 = dirección base
load  R2, 0(R0)      ; R2 = a = 8
lda   R3, 2          ; R3 = 2 (shift amount para ×4)
lsh   R4, R2, R3     ; R4 = a << 2 = a × 4 = 32
add   R5, R4, R2     ; R5 = a×4 + a = a×5 = 40
store R5, 4(R0)      ; c = 40
hlt`
    },
    {
      label: '0CUNS — INC y DEC: contadores',
      code: `; 0CUNS: demostración de inc y dec
; inc = R + 1,  dec = R - 1  (Formato III)

lda   R0, 16
load  R1, 0(R0)      ; R1 = a = 8
inc   R1             ; R1 = 9
inc   R1             ; R1 = 10
dec   R1             ; R1 = 9
store R1, 4(R0)      ; c = a + 1 = 9
hlt`
    },
    {
      label: '0CUNS — JZ: salto condicional (si cero)',
      code: `; 0CUNS: jz — salta si Rd == 0
; Pseudocódigo: if (b == 0) c = 99; else c = a + b
; Con b=5 (no cero), se ejecuta c = a + b

lda   R0, 16
load  R2, 0(R0)      ; R2 = a = 8
load  R3, 2(R0)      ; R3 = b = 5
jz    R3, es_cero    ; si R3 == 0 salta a es_cero
add   R4, R2, R3     ; R4 = a + b = 13
store R4, 4(R0)      ; c = 13
hlt
es_cero:
lda   R4, 99
store R4, 4(R0)      ; c = 99
hlt`
    },
    {
      label: '0CUNS — JG: salto si mayor',
      code: `; 0CUNS: jg — salta si Rd > 0
; Pseudocódigo: if (a > b) c = a - b; else c = b - a
; Con a=8 > b=5 → c = a - b = 3

lda   R0, 16
load  R2, 0(R0)      ; R2 = a = 8
load  R3, 2(R0)      ; R3 = b = 5
sub   R4, R2, R3     ; R4 = a - b = 3
jg    R4, es_mayor   ; R4=3 > 0 → salto TOMADO
sub   R4, R3, R2     ; (rama else: R4 = b - a)
es_mayor:
store R4, 4(R0)      ; c = 3
hlt`
    },
    {
      label: '0CUNS — CALL: llamada a subrutina',
      code: `; 0CUNS: call Rd, etiqueta + jmp Rd (retorno)
; Rd ← PC+1 (guarda dirección de retorno)
; PC ← etiqueta (salta a la subrutina)

lda   R0, 16
load  R2, 0(R0)      ; R2 = a = 8
call  R7, sub_doble  ; R7 = retorno, salta a sub_doble
store R4, 4(R0)      ; c = a * 2 = 16
hlt
sub_doble:
add   R4, R2, R2     ; R4 = R2 + R2 = 16
jmp   R7             ; retorna al punto después del call`
    },
    {
      label: '0CUNS — Ensamblado: instrucción Formato I',
      code: `; 0CUNS — FORMATO I: op(4) d(4) s(4) t(4)
; add R3, R2, R4 → op=0, d=3, s=2, t=4
; Binario: 0000 0011 0010 0100 = 0x0324
; Hex: 03 24

; Demostración del formato de instrucción:
lda   R0, 16         ; Formato II: op=8, d=0, addr=0x10
load  R2, 0(R0)      ; Formato I: load (op=6), d=2, s=0, t=0(offset)
load  R3, 2(R0)      ; Formato I: load (op=6), d=3, s=0, t=2
add   R4, R2, R3     ; Formato I: add  (op=0), d=4, s=2, t=3
store R4, 4(R0)      ; Formato I: store(op=7), d=4, s=0, t=4(offset)
hlt                  ; Formato III: op=F, d=0`
    },
    {
      label: '0CUNS — Pseudocódigo 1 del parcial (lsh/rsh)',
      code: `; Equivalente al Pseudocódigo 1 del parcial usando lsh/rsh
; if (0 < RB && RB <= 15) RB = 4 * RB
; else                     RB = RB / 4
;
; Con RB = R1 = 3 (valor del teclado)
; Rama IF: 3 > 0 y 3 <= 15 → RB = 4*3 = 12
;
; lsh Rd, Rs, Rt → Rd = Rs << Rt  (equivale a multiplicar por 2^Rt)
; rsh Rd, Rs, Rt → Rd = Rs >> Rt  (equivale a dividir por 2^Rt)
;
; 4 * RB = RB << 2  |  RB / 4 = RB >> 2

lda   R1, 3          ; R1 = RB = 3 (entrada del teclado)
lda   R0, 16         ; R0 = dir base

; Calculamos ambas ramas:
lda   R5, 2          ; R5 = 2 (shift amount para x4 o /4)
lsh   R2, R1, R5     ; R2 = RB << 2 = 3*4 = 12  (rama IF)
rsh   R3, R1, R5     ; R3 = RB >> 2 = 3/4 = 0   (rama ELSE)

; Guardamos resultado de rama IF (0 < 3 <= 15 → TRUE)
store R2, 2(R0)      ; RB = 12 → MEM[18]

; Verificación del resultado:
load  R6, 2(R0)      ; R6 = MEM[18] = 12 (comprobamos)
hlt`
    },
  ],
  risc: [
    {
      label: 'RISC — c = a + b (básico)',
      code: `; RISC: Load/Store puro. ALU SOLO con registros.
; c = a + b  (a=8, b=5 → c=13)

LOAD R1, a       ; R1 = MEM[a] = 8   (1 acceso MEM)
LOAD R2, b       ; R2 = MEM[b] = 5   (1 acceso MEM)
ADD  R3, R1, R2  ; R3 = R1 + R2 = 13 (0 accesos MEM — ALU con regs)
STORE R3, c      ; MEM[c] = 13       (1 acceso MEM)
; Total: 3 accesos a memoria`
    },
    {
      label: 'RISC — Diferencia de cuadrados (a+b)*(a-b)',
      code: `; RISC: c = (a+b)*(a-b) = a²-b²
; a=8, b=5 → (13)*(3) = 39

LOAD R1, a
LOAD R2, b
ADD  R3, R1, R2  ; R3 = a + b = 13
SUB  R4, R1, R2  ; R4 = a - b = 3
MUL  R5, R3, R4  ; R5 = (a+b)*(a-b) = 39
STORE R5, c`
    },
    {
      label: 'RISC — Shift right = división por 2',
      code: `; RISC: SHR divide por 2 (sin acceso a memoria)
; a=8 → a/2 = 4

LOAD R1, a
SHR  R2, R1, #1  ; R2 = R1 >> 1 = 8 / 2 = 4
STORE R2, c`
    },
    {
      label: 'RISC — Shift left = multiplicar por 2',
      code: `; RISC: SHL multiplica por 2^n
; a=8 → a*4 = 32 (SHL 2 = *4)

LOAD R1, a
SHL  R2, R1, #2  ; R2 = R1 << 2 = 8 * 4 = 32
STORE R2, c`
    },
    {
      label: 'RISC — AND/OR/XOR operaciones lógicas',
      code: `; RISC: operaciones bit a bit
; a=8=0b1000, b=5=0b0101

LOAD R1, a
LOAD R2, b
AND  R3, R1, R2  ; R3 = a AND b = 0b0000 = 0  (bits en común)
OR   R4, R1, R2  ; R4 = a OR  b = 0b1101 = 13 (bits en cualquiera)
XOR  R5, R1, R2  ; R5 = a XOR b = 0b1101 = 13 (bits distintos)
STORE R3, c
STORE R4, d`
    },
    {
      label: 'RISC — Swap XOR (sin variable temp)',
      code: `; RISC: swap sin variable temporal usando XOR
; Propiedad: A XOR B XOR B = A

LOAD R1, a       ; R1 = a = 8
LOAD R2, b       ; R2 = b = 5
XOR  R1, R1, R2  ; R1 = a XOR b
XOR  R2, R1, R2  ; R2 = (a XOR b) XOR b = a
XOR  R1, R1, R2  ; R1 = (a XOR b) XOR a = b
STORE R1, c      ; c = b (original)
STORE R2, d      ; d = a (original)`
    },
  ],
  cisc: [
    {
      label: 'CISC — c = a + b (ALU con memoria directo)',
      code: `; CISC: la ALU puede operar directamente desde memoria
; ¡No hace falta hacer LOAD primero!
; c = a + b  (a=8, b=5 → c=13)

ADD  R1, a, b    ; R1 = MEM[a] + MEM[b] = 13  (2 accesos MEM en 1 instrucción!)
STORE R1, c      ; c = 13
; Solo 3 accesos MEM (vs 3 en RISC) pero en menos instrucciones`
    },
    {
      label: 'CISC — Expresión compleja en pocas instrucciones',
      code: `; CISC: c = (a + b) * d
; a=8, b=5, d=3 → (13)*3 = 39

ADD  R1, a, b    ; R1 = a + b = 13  (accede a MEM[a] y MEM[b])
MUL  R2, R1, d   ; R2 = R1 * MEM[d] = 39
STORE R2, c`
    },
    {
      label: 'CISC — AND lógico directo de memoria',
      code: `; CISC: AND directo desde memoria
; a=8=0b1000, b=5=0b0101

AND  R1, a, b    ; R1 = MEM[a] AND MEM[b] = 0
OR   R2, a, b    ; R2 = MEM[a] OR  MEM[b] = 13
STORE R1, c
STORE R2, d`
    },
  ],
  addr0: [
    {
      label: '0-dir — c = a + b (pila básico)',
      code: `; 0-dir (Pila): sin operandos explícitos en ALU
; Los operandos se toman implícitamente del tope de pila (TOS)
; c = a + b  (a=8, b=5 → c=13)

PUSH a           ; pila ← MEM[a]=8    →  [8]
PUSH b           ; pila ← MEM[b]=5    →  [8, 5]  TOS=5
ADD              ; pila: saca 8 y 5, empuja 8+5=13  →  [13]
POP  c           ; MEM[c] ← TOS=13   →  pila vacía`
    },
    {
      label: '0-dir — c = (a+b)²  usando DUP',
      code: `; 0-dir: elevar al cuadrado con DUP
; DUP duplica el tope de pila sin sacarlo

PUSH a
PUSH b
ADD              ; TOS = a + b = 13
DUP              ; pila: [13, 13]  (TOS duplicado)
MUL              ; TOS = 13 × 13 = 169
POP  c           ; c = 169 = (a+b)²`
    },
    {
      label: '0-dir — c = (a-b)*2  con DUP',
      code: `; 0-dir: doblar sin shift
; c = (a-b) * 2  usando DUP + ADD

PUSH a
PUSH b
SUB              ; TOS = a - b = 3
DUP              ; pila: [3, 3]
ADD              ; TOS = 3 + 3 = 6  (= (a-b)*2)
POP  c`
    },
    {
      label: '0-dir — XOR y operaciones lógicas',
      code: `; 0-dir: operaciones bit a bit con la pila

PUSH a
PUSH b
XOR              ; TOS = a XOR b
POP  c

; AND:
PUSH a
PUSH b
AND
POP  d`
    },
    {
      label: '0-dir — SWAP: intercambiar tope de pila',
      code: `; 0-dir: SWAP intercambia TOS y TOS-1
; Útil para cambiar el orden de operandos

PUSH a           ; pila: [a]
PUSH b           ; pila: [a, b]  TOS=b
SWAP             ; pila: [b, a]  TOS=a  (orden invertido)
ADD              ; igual que sin swap: a+b (suma es conmutativa)
POP  c`
    },
  ],
  addr1: [
    {
      label: '1-dir — c = a + b (Acumulador)',
      code: `; 1-dir: solo 1 operando explícito.
; ACC (R0) es destino implícito siempre.
; c = a + b  (a=8, b=5 → c=13)

LOAD a           ; ACC = MEM[a] = 8
ADD  b           ; ACC = ACC + MEM[b] = 8 + 5 = 13
STORE c          ; MEM[c] = ACC = 13`
    },
    {
      label: '1-dir — Expresión con múltiples ops',
      code: `; 1-dir: c = (a + b) - d  usando solo ACC
; a=8, b=5, d=3 → (13)-3 = 10

LOAD a           ; ACC = a = 8
ADD  b           ; ACC = 8 + 5 = 13
SUB  d           ; ACC = 13 - 3 = 10
STORE c`
    },
    {
      label: '1-dir — AND/OR lógico',
      code: `; 1-dir: ACC = a AND b

LOAD a           ; ACC = 8
AND  b           ; ACC = 8 AND 5 = 0
STORE c`
    },
  ],
  addr1_5: [
    {
      label: '1.5-dir — c = a + b (Registro destructivo)',
      code: `; 1.5-dir: OP Rd, src → Rd = Rd OP src (destructivo)
; c = a + b

LOAD R1, a       ; R1 = a = 8
ADD  R1, b       ; R1 = R1 + MEM[b] = 8 + 5 = 13  (R1 sobrescrito)
STORE R1, c      ; c = 13`
    },
    {
      label: '1.5-dir — Shift derecha (÷2)',
      code: `; 1.5-dir: SHR Rd, #n → Rd = Rd >> n

LOAD R1, a       ; R1 = 8
SHR  R1, #1      ; R1 = R1 >> 1 = 8 / 2 = 4
STORE R1, c`
    },
  ],
  addr2: [
    {
      label: '2-dir — c = a + b',
      code: `; 2-dir: OP Rd, src → Rd = Rd OP src
; Necesitamos LOAD por separado ya que ADD Rd, src usa Rd como primer op.

LOAD R1, a       ; R1 = a = 8
LOAD R2, b       ; R2 = b = 5
ADD  R1, R2      ; R1 = R1 + R2 = 13  (R1 sobrescrito)
STORE R1, c`
    },
    {
      label: '2-dir — XOR swap (sin temp)',
      code: `; 2-dir: swap a y b usando XOR

LOAD R1, a
LOAD R2, b
XOR  R1, R2      ; R1 = a XOR b
XOR  R2, R1      ; R2 = b XOR (a XOR b) = a
XOR  R1, R2      ; R1 = (a XOR b) XOR a = b
STORE R2, c      ; c = a original
STORE R1, d      ; d = b original`
    },
  ],
  addr3: [
    {
      label: '3-dir — c = a + b (máxima flexibilidad)',
      code: `; 3-dir: 3 operandos independientes.
; Los operandos fuente NO son sobreescritos.
; c = a + b

ADD  R3, a, b    ; R3 = MEM[a] + MEM[b] = 13  (3 operandos!)
STORE R3, c`
    },
    {
      label: '3-dir — c = (a+b) * (a-b)',
      code: `; 3-dir: diferencia de cuadrados en pocas instrucciones
; a=8, b=5 → (13)*(3) = 39

ADD  R1, a, b    ; R1 = a + b = 13
SUB  R2, a, b    ; R2 = a - b = 3   (¡a y b intactos!)
MUL  R3, R1, R2  ; R3 = R1 * R2 = 39
STORE R3, c`
    },
    {
      label: '3-dir — Suma de 4 variables',
      code: `; 3-dir: c = a + b + c + d en 3 instrucciones

ADD  R1, a, b    ; R1 = a + b = 13
ADD  R2, c, d    ; R2 = c + d = 3  (c aún no sobreescrito)
ADD  R3, R1, R2  ; R3 = a+b+c+d = 16
STORE R3, c      ; resultado en c`
    },
  ],
};

function buildPresetsDropdown() {
  const sel = document.getElementById('preset-select');
  if (!sel) return;
  const presets = PRESETS[currentArch] || [];
  // Group labels by operation type
  sel.innerHTML = `<option value="">✦ Cargar preset...</option>`;
  if (presets.length === 0) return;
  const grp = document.createElement('optgroup');
  grp.label = `── ${ARCH_DEFS[currentArch].name} ──`;
  presets.forEach((p, i) => {
    const opt = document.createElement('option');
    opt.value = `${currentArch}:${i}`;
    opt.textContent = p.label;
    grp.appendChild(opt);
  });
  sel.appendChild(grp);
}

function loadPreset(val) {
  if (!val) return;
  const [arch, idxStr] = val.split(':');
  const idx = parseInt(idxStr);
  const preset = PRESETS[arch]?.[idx];
  if (!preset) return;
  document.getElementById('code-editor').value = preset.code;
  updateLineNums();
  document.getElementById('preset-select').value = '';
  // Auto-run
  runSandbox();
}

function loadExample() {
  const presets = PRESETS[currentArch];
  if (presets && presets.length > 0) {
    const p = presets[Math.floor(Math.random() * presets.length)];
    document.getElementById('code-editor').value = p.code;
  } else {
    // fallback
    document.getElementById('code-editor').value = `; ${ARCH_DEFS[currentArch].name}\n` + (ARCH_DEFS[currentArch].examples || []).join('\n');
  }
  updateLineNums();
}
// (old examples removed — see PRESETS object above)



function updateLineNums() {
  const ed = document.getElementById('code-editor');
  const lines = ed.value.split('\n').length;
  document.getElementById('line-nums').innerHTML = Array.from({length:lines},(_,i)=>i+1).join('<br>');
}

// ══════════════════════════════════════════════════════════
// TABS & OUTPUT TABS
