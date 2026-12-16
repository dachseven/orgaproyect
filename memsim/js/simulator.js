// ══════════════════════════════════════════════════════════
// SYMBOLIC MATH ENGINE
// ══════════════════════════════════════════════════════════
// SYMBOLIC ANALYSIS ENGINE
// Tracks symbolic expressions through registers, memory and
// the stack to infer what the program computes mathematically
// ══════════════════════════════════════════════════════════
function analyzeProgram(lines) {
  const symRegs = {};
  const numRegs = {};
  for (let i = 0; i < 16; i++) { symRegs['R'+i] = '0'; numRegs['R'+i] = 0; }
  const symMem  = {};
  const numMem  = {};

  // Symbolic stack for 0-dir analysis — each entry: {sym, num}
  const symStack = [];

  Object.entries(vars).forEach(([name, addr]) => {
    symMem[addr] = name;
    numMem[addr] = readMem(addr);
  });

  const ops = [];
  const memWrites = [];

  // ── helpers ──
  function symSrc(tok) {
    tok = tok.trim().replace(',','');
    if (tok.startsWith('#')) return { sym: tok.slice(1), num: parseInt(tok.slice(1))||0 };
    if (/^R[0-7]$/i.test(tok)) { const n=tok.toUpperCase(); return { sym: symRegs[n], num: numRegs[n] }; }
    if (/^\(R[0-7]\)$/i.test(tok)) {
      const rn=tok.slice(1,-1).toUpperCase();
      const addr=numRegs[rn];
      return { sym: symMem[addr]??`MEM[${addr}]`, num: numMem[addr]??0 };
    }
    const dispM=tok.match(/^(-?\d+)\(R([0-7])\)$/i);
    if (dispM) {
      const addr=numRegs['R'+dispM[2]]+parseInt(dispM[1]);
      return { sym: symMem[addr]??`MEM[${addr}]`, num: numMem[addr]??0 };
    }
    const va=addrOfVar(tok);
    if (va!==null) return { sym: tok.toLowerCase(), num: readMem(va) };
    if (/^0x/i.test(tok)) { const addr=parseInt(tok,16); return { sym: symMem[addr]??`MEM[${addr}]`, num: numMem[addr]??0 }; }
    if (/^\d+$/.test(tok)) { const addr=parseInt(tok); return { sym: symMem[addr]??`MEM[${addr}]`, num: numMem[addr]??0 }; }
    return { sym: tok, num: 0 };
  }

  function needsParens(sym, parentOp) {
    // Does this sub-expression need parentheses given the parent operation?
    if (!sym || sym.length === 0) return false;
    const hasAdd = /[+\-]/.test(sym.replace(/\([^()]*\)/g,''));
    const isMulDiv = ['MUL','DIV','SHL','SHR','AND','OR','XOR'].includes(parentOp);
    return hasAdd && isMulDiv;
  }

  function wrap(sym, parentOp) {
    return needsParens(sym, parentOp) ? `(${sym})` : sym;
  }

  function simplify(s) {
    if (!s) return '0';
    s = s.replace(/\b0\s*\+\s*/g,'').replace(/\s*\+\s*0\b/g,'');
    s = s.replace(/\b1\s*×\s*/g,'').replace(/\s*×\s*1\b/g,'');
    // collapse identical operands in multiply: x × x → x²
    s = s.replace(/^([a-z]+)\s*×\s*\1$/, '$1²');
    // flatten: (a + b) + (c + d) → a + b + c + d
    s = s.replace(/\(([^()]+)\)\s*\+\s*\(([^()]+)\)/, '$1 + $2');
    return s.trim() || '0';
  }

  function aluSym(sym1, sym2, op, num1, num2) {
    const opStr = {ADD:'+',SUB:'-',MUL:'×',DIV:'÷',AND:'AND',OR:'OR',XOR:'XOR',SHL:'<<',SHR:'>>'}[op]||op;
    let numRes = null;
    switch(op) {
      case 'ADD': numRes=(num1+num2)&0xFFFF; break;
      case 'SUB': numRes=(num1-num2+65536)&0xFFFF; break;
      case 'MUL': numRes=(num1*num2)&0xFFFF; break;
      case 'DIV': numRes=num2===0?0:Math.floor(num1/num2); break;
      case 'AND': numRes=num1&num2; break;
      case 'OR':  numRes=num1|num2; break;
      case 'XOR': numRes=num1^num2; break;
      case 'SHL': numRes=(num1<<num2)&0xFFFF; break;
      case 'SHR': numRes=(num1>>num2)&0xFFFF; break;
    }
    const s1 = wrap(sym1, op);
    const s2 = wrap(sym2, op);
    const rawSym = `${s1} ${opStr} ${s2}`;
    return { sym: simplify(rawSym), num: numRes };
  }

  // ── pattern detection helpers ──
  function detectPattern(sym) {
    // x² patterns
    if (/^([a-z]+)²$/.test(sym)) return `cuadrado de ${sym.replace('²','')}`;
    if (/^([a-z]+)\s*×\s*\1$/.test(sym)) {
      const m = sym.match(/^([a-z]+)/);
      return m ? `cuadrado de ${m[1]}  (${m[1]}²)` : null;
    }
    // (a + b) × (a - b) = a² - b²  — diff of squares
    const diffSq = sym.match(/^\(([a-z]+)\s*\+\s*([a-z]+)\)\s*×\s*\(([a-z]+)\s*-\s*([a-z]+)\)$/);
    if (diffSq && diffSq[1]===diffSq[3] && diffSq[2]===diffSq[4])
      return `diferencia de cuadrados  (${diffSq[1]}² − ${diffSq[2]}²)`;
    // linear: k × x + c or x + x = 2x
    if (/^([a-z]+)\s*\+\s*\1$/.test(sym)) {
      const m=sym.match(/^([a-z]+)/); return m?`doble de ${m[1]}  (2${m[1]})`:null;
    }
    // sum of multiple different vars
    const terms = sym.split(/\s*\+\s*/);
    if (terms.length >= 3 && terms.every(t => /^[a-z]+$/.test(t.trim())))
      return `suma de ${terms.length} variables  (${terms.join(' + ')})`;
    // product of two different vars
    if (/^([a-z]+)\s*×\s*([a-z]+)$/.test(sym)) {
      const m=sym.match(/^([a-z]+)\s*×\s*([a-z]+)$/);
      return m?`producto de ${m[1]} y ${m[2]}`:null;
    }
    return null;
  }

  // ── 0-dir stack analysis ──
  function analyzeStack(lines) {
    const stackTrace = []; // step-by-step
    const ALU_OPS = ['ADD','SUB','MUL','DIV','AND','OR','XOR','SHL','SHR'];
    const stackWrites = []; // {varName, sym, num}

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(';')) continue;
      const ci = line.indexOf(';');
      const clean = ci>=0 ? line.slice(0,ci).trim() : line;
      if (!clean) continue;

      const tokens = clean.split(/\s+/);
      let op = tokens[0].toUpperCase();
      // apply aliases
      if (op==='MPY'||op==='MULT'||op==='IMUL') op='MUL';
      if (op==='LD') op='LOAD';
      if (op==='ST') op='STORE';
      const args = tokens.slice(1).join(' ').split(',').map(t=>t.trim()).filter(Boolean);

      try {
        if (op === 'PUSH') {
          if (!args[0]) continue;
          const s = symSrc(args[0]);
          symStack.push(s);
          const stackView = symStack.map(e=>e.sym).join(', ');
          stackTrace.push({
            instr: clean,
            desc: `push ${s.sym}=${s.num}`,
            stackStr: `[${stackView}] ← TOS`
          });
        } else if (op === 'POP') {
          if (!args[0] || symStack.length === 0) continue;
          const top = symStack.pop();
          const dstAddr = addrOfVar(args[0]);
          const varName = args[0].toLowerCase();
          if (dstAddr !== null) {
            symMem[dstAddr] = top.sym;
            numMem[dstAddr] = top.num;
            stackWrites.push({ varName, sym: top.sym, num: top.num });
            memWrites.push({ addr: dstAddr, varName, sym: top.sym, num: top.num });
          }
          const stackView = symStack.map(e=>e.sym).join(', ');
          stackTrace.push({
            instr: clean,
            desc: `${varName} := ${top.sym}  (= ${top.num})`,
            stackStr: stackView ? `[${stackView}] ← TOS` : `[ vacía ]`
          });
          ops.push(`${varName} := ${top.sym}  (= ${top.num})`);
        } else if (op === 'DUP') {
          if (symStack.length === 0) continue;
          const top = symStack[symStack.length-1];
          symStack.push({...top});
          const stackView = symStack.map(e=>e.sym).join(', ');
          stackTrace.push({
            instr: clean,
            desc: `dup ${top.sym}`,
            stackStr: `[${stackView}] ← TOS`
          });
        } else if (op === 'SWAP') {
          if (symStack.length < 2) continue;
          const a2 = symStack.pop(), b2 = symStack.pop();
          symStack.push(a2); symStack.push(b2);
          const stackView = symStack.map(e=>e.sym).join(', ');
          stackTrace.push({
            instr: clean,
            desc: `swap → TOS es ahora ${b2.sym}`,
            stackStr: `[${stackView}] ← TOS`
          });
        } else if (ALU_OPS.includes(op)) {
          if (symStack.length < 2) continue;
          const v2 = symStack.pop();
          const v1 = symStack.pop();
          const res = aluSym(v1.sym, v2.sym, op, v1.num, v2.num);
          symStack.push(res);
          const stackView = symStack.map(e=>e.sym).join(', ');
          const opStr = {ADD:'+',SUB:'-',MUL:'×',DIV:'÷',AND:'AND',OR:'OR',XOR:'XOR',SHL:'<<',SHR:'>>'}[op];
          stackTrace.push({
            instr: clean,
            desc: `${v1.sym} ${opStr} ${v2.sym} = ${res.sym}  (= ${res.num})`,
            stackStr: `[${stackView}] ← TOS`
          });
        }
      } catch(e) {}
    }

    return { stackTrace, stackWrites };
  }

  // ── register-based analysis (non-stack archs) ──
  function analyzeRegisters(lines) {
    const isOcuns = !!ARCH_DEFS[currentArch].ocuns;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith(';')) continue;
      const ci = line.indexOf(';');
      let clean = ci>=0 ? line.slice(0,ci).trim() : line;
      if (!clean) continue;
      const lblM = clean.match(/^[A-Za-z_][A-Za-z0-9_]*:\s*(.*)/);
      if (lblM) {
        clean = lblM[1].trim();
        if (!clean) continue;
      }

      const tokens = clean.split(/\s+/);
      let op = tokens[0].toUpperCase();
      if (!isOcuns && (op==='MPY'||op==='MULT'||op==='IMUL')) op='MUL';
      if (op==='LD') op='LOAD';
      if (!isOcuns && op==='LDA') op='LOAD';
      if (op==='ST') op='STORE';
      if (op==='LSH') op='SHL';
      if (op==='RSH') op='SHR';
      if (op==='HLT'||op==='INC'||op==='DEC'||op==='JZ'||op==='JG'||op==='JMP'||op==='CALL') {
        // Handle OCUNS-only ops symbolically — skip silently for non-OCUNS archs
        if (!isOcuns) continue;
        if (op==='INC') {
          const rd = (tokens[1]||'').toUpperCase().replace(',','');
          const m = rd.match(/^R(\d+)$/);
          if (m && parseInt(m[1],10) <= 15) {
            const rk = 'R' + parseInt(m[1],10);
            const prev = symRegs[rk] ?? '0';
            const prevN = numRegs[rk] ?? 0;
            symRegs[rk] = prev === '0' ? '1' : `${prev} + 1`;
            numRegs[rk] = (prevN + 1) & 0xFFFF;
            ops.push(`${rk} := ${symRegs[rk]}  (= ${numRegs[rk]})`);
          }
        } else if (op==='DEC') {
          const rd = (tokens[1]||'').toUpperCase().replace(',','');
          const m = rd.match(/^R(\d+)$/);
          if (m && parseInt(m[1],10) <= 15) {
            const rk = 'R' + parseInt(m[1],10);
            const prev = symRegs[rk] ?? '0';
            const prevN = numRegs[rk] ?? 0;
            symRegs[rk] = `${prev} − 1`;
            numRegs[rk] = (prevN - 1 + 65536) & 0xFFFF;
            ops.push(`${rk} := ${symRegs[rk]}  (= ${numRegs[rk]})`);
          }
        } else if (op==='JZ') {
          const rd = (tokens[1]||'').toUpperCase().replace(',','');
          const m = rd.match(/^R(\d+)$/);
          const rk = m ? ('R' + Math.min(15, parseInt(m[1],10))) : 'R0';
          const sym = symRegs[rk] ?? '?';
          const num = numRegs[rk] ?? 0;
          ops.push(`if (${sym}=${num}) == 0: salto  [jz — control de flujo]`);
        } else if (op==='JG') {
          const rd = (tokens[1]||'').toUpperCase().replace(',','');
          const m = rd.match(/^R(\d+)$/);
          const rk = m ? ('R' + Math.min(15, parseInt(m[1],10))) : 'R0';
          const sym = symRegs[rk] ?? '?';
          const num = toSigned16(numRegs[rk] ?? 0);
          ops.push(`if (${sym}=${num}) > 0: salto  [jg — control de flujo]`);
        } else if (op==='HLT') {
          ops.push(`[hlt] CPU detenida — fin del programa`);
        } else if (op==='CALL') {
          const parts = tokens.slice(1).join(' ').split(',').map(t=>t.trim());
          ops.push(`[call] PC → ${parts[0]||'Rd'}, salto a ${parts[1]||'addr'}`);
        }
        continue;
      }
      const args = tokens.slice(1).join(' ').split(',').map(t=>t.trim()).filter(Boolean);
      const arch = ARCH_DEFS[currentArch];

      // OCUNS lda Rd, imm
      if (isOcuns && op==='LDA' && args.length>=2) {
        const m = args[0].match(/^R(\d+)$/i);
        if (m && parseInt(m[1],10) <= 15) {
          const rk = 'R' + parseInt(m[1],10);
          const tok = args[1].trim();
          let imm = NaN;
          if (/^0x[0-9a-f]+$/i.test(tok)) imm = parseInt(tok, 16);
          else if (/^[0-9a-f]+h$/i.test(tok)) imm = parseInt(tok.slice(0,-1), 16);
          else imm = parseInt(tok, 10);
          symRegs[rk] = isNaN(imm) ? args[1] : String(imm & 0xFFFF);
          numRegs[rk] = isNaN(imm) ? 0 : (imm & 0xFFFF);
          ops.push(`${rk} := ${symRegs[rk]}  (constante/dir. base)`);
        }
        continue;
      }

      // OCUNS load: load Rd, offset(Rs)
      if (isOcuns && op==='LOAD') {
        if (args.length < 2) continue;
        const rdM = args[0].match(/^R(\d+)$/i);
        if (!rdM || parseInt(rdM[1],10) > 15) continue;
        const rk = 'R' + parseInt(rdM[1],10);
        // parse offset(Rs)
        const dispM = args[1].match(/^(-?\d+|0x[0-9a-f]+)\(R(\d+)\)$/i);
        if (dispM && parseInt(dispM[2],10) <= 15) {
          const offset = parseInt(dispM[1], /^0x/i.test(dispM[1]) ? 16 : 10);
          const baseReg = 'R' + parseInt(dispM[2],10);
          const baseVal = numRegs[baseReg] ?? 0;
          const addr = baseVal + offset;
          const varName = varAtAddr(addr) ?? `MEM[${addr}]`;
          const varSym = symMem[addr] ?? varName;
          const varNum = numMem[addr] ?? readMem(addr);
          symRegs[rk] = varSym; numRegs[rk] = varNum;
          ops.push(`${rk} := ${varSym}  (= ${varNum})   [cargado de MEM[${baseReg}(${baseVal})+${offset}]=${addr}]`);
        }
        continue;
      }

      // OCUNS store: store Rs, offset(Rd)
      if (isOcuns && op==='STORE') {
        if (args.length < 2) continue;
        const rsM = args[0].match(/^R(\d+)$/i);
        if (!rsM || parseInt(rsM[1],10) > 15) continue;
        const rsk = 'R' + parseInt(rsM[1],10);
        const dispM = args[1].match(/^(-?\d+|0x[0-9a-f]+)\(R(\d+)\)$/i);
        if (dispM && parseInt(dispM[2],10) <= 15) {
          const offset = parseInt(dispM[1], /^0x/i.test(dispM[1]) ? 16 : 10);
          const baseReg = 'R' + parseInt(dispM[2],10);
          const baseVal = numRegs[baseReg] ?? 0;
          const addr = baseVal + offset;
          const varName = varAtAddr(addr) ?? `MEM[${addr}]`;
          const sym = symRegs[rsk] ?? '?';
          const num = numRegs[rsk] ?? 0;
          symMem[addr] = sym; numMem[addr] = num;
          memWrites.push({ addr, varName, sym, num });
          ops.push(`MEM[${varName}=${addr}] := ${rsk}=${sym}  (= ${num})`);
        }
        continue;
      }

      // OCUNS ALU: op Rd, Rs, Rt
      if (isOcuns && ['ADD','SUB','AND','XOR','SHL','SHR'].includes(op)) {
        if (args.length < 3) continue;
        const rdM = args[0].match(/^R(\d+)$/i), rsM = args[1].match(/^R(\d+)$/i), rtM = args[2].match(/^R(\d+)$/i);
        if (!rdM || !rsM || !rtM) continue;
        const rdk = 'R' + parseInt(rdM[1],10);
        const rsk = 'R' + parseInt(rsM[1],10);
        const rtk = 'R' + parseInt(rtM[1],10);
        const s1 = { sym: symRegs[rsk] ?? '0', num: numRegs[rsk] ?? 0 };
        const s2 = { sym: symRegs[rtk] ?? '0', num: numRegs[rtk] ?? 0 };
        const res = aluSym(s1.sym, s2.sym, op, s1.num, s2.num);
        symRegs[rdk] = res.sym; numRegs[rdk] = res.num;
        const opStr = {ADD:'+',SUB:'−',AND:'AND',XOR:'XOR',SHL:'<<',SHR:'>>'}[op];
        ops.push(`${rdk} := ${s1.sym} ${opStr} ${s2.sym}  =  ${res.sym}  (= ${res.num})`);
        continue;
      }

      try {
        if (op==='LOAD') {
          if (arch.accumulator) {
            if (!args[0]) continue;
            const s=symSrc(args[0]);
            symRegs['R0']=s.sym; numRegs['R0']=s.num;
            ops.push(`ACC := ${s.sym}  (= ${s.num})`);
          } else {
            if (args.length<2) continue;
            const dst=args[0].toUpperCase();
            if (!/^R[0-7]$/.test(dst)) continue;
            const s=symSrc(args[1]);
            symRegs[dst]=s.sym; numRegs[dst]=s.num;
            ops.push(`${dst} := ${s.sym}  (= ${s.num})`);
          }
        } else if (op==='STORE') {
          if (arch.accumulator) {
            if (!args[0]) continue;
            const dstAddr = addrOfVar(args[0]) ?? parseInt(args[0]);
            const varName = varAtAddr(dstAddr) ?? args[0];
            symMem[dstAddr]=symRegs['R0']; numMem[dstAddr]=numRegs['R0'];
            memWrites.push({ addr:dstAddr, varName, sym:symMem[dstAddr], num:numMem[dstAddr] });
            ops.push(`MEM[${varName}] := ${symMem[dstAddr]}  (= ${numMem[dstAddr]})`);
          } else {
            if (args.length<2) continue;
            const rs=args[0].toUpperCase();
            const dstAddr = addrOfVar(args[1]) ?? parseInt(args[1]);
            const varName = varAtAddr(dstAddr) ?? args[1];
            symMem[dstAddr]=symRegs[rs]??'?'; numMem[dstAddr]=numRegs[rs]??0;
            memWrites.push({ addr:dstAddr, varName, sym:symMem[dstAddr], num:numMem[dstAddr] });
            ops.push(`MEM[${varName}] := ${symMem[dstAddr]}  (= ${numMem[dstAddr]})`);
          }
        } else if (op==='MOV') {
          if (arch.accumulator) {
            if (!args[0]) continue;
            const s=symSrc(args[0]);
            symRegs['R0']=s.sym; numRegs['R0']=s.num;
            ops.push(`ACC := ${s.sym}  (= ${s.num})`);
          } else {
            if (args.length<2) continue;
            const dst=args[0].toUpperCase();
            if (!/^R[0-7]$/.test(dst)) continue;
            const s=symSrc(args[1]);
            symRegs[dst]=s.sym; numRegs[dst]=s.num;
            ops.push(`${dst} := ${s.sym}  (= ${s.num})`);
          }
        } else if (['ADD','SUB','MUL','DIV','AND','OR','XOR','SHL','SHR'].includes(op)) {
          if (arch.accumulator) {
            if (!args[0]) continue;
            const s1 = { sym: symRegs['R0'], num: numRegs['R0'] };
            const s2 = symSrc(args[0]);
            const res = aluSym(s1.sym, s2.sym, op, s1.num, s2.num);
            symRegs['R0']=res.sym; numRegs['R0']=res.num;
            ops.push(`ACC := ${res.sym}  (= ${res.num})`);
          } else {
            if (args.length<2) continue;
            const dst=args[0].toUpperCase();
            if (!/^R[0-7]$/.test(dst)) continue;
            let s1, s2;
            if (args.length===2) {
              s1 = { sym: symRegs[dst], num: numRegs[dst] };
              s2 = symSrc(args[1]);
            } else {
              s1 = symSrc(args[1]);
              s2 = symSrc(args[2]);
            }
            const res = aluSym(s1.sym, s2.sym, op, s1.num, s2.num);
            symRegs[dst]=res.sym; numRegs[dst]=res.num;
            ops.push(`${dst} := ${res.sym}  (= ${res.num})`);
          }
        }
      } catch(e) {}
    }
  }

  // ── dispatch ──
  let stackTrace = [];
  let stackWrites = [];
  if (ARCH_DEFS[currentArch].stackBased) {
    const r = analyzeStack(lines);
    stackTrace = r.stackTrace;
    stackWrites = r.stackWrites;
  } else {
    analyzeRegisters(lines);
  }

  const finalExprs = memWrites.map(w => `${w.varName} = ${w.sym}`);
  let programSummary = '';
  let patternHint = '';
  if (memWrites.length > 0) {
    const last = memWrites[memWrites.length-1];
    programSummary = `${last.varName} = ${last.sym}`;
    if (last.num !== undefined) programSummary += `  →  con valores actuales: ${last.num}`;
    patternHint = detectPattern(last.sym) || '';
  }

  return { ops, memWrites, finalExprs, programSummary, symRegs, numRegs, stackTrace, stackWrites, patternHint };
}

function detectPatternPublic(sym) {
  if (!sym) return null;
  if (/^([a-z]+)(?:²|Â²)$/.test(sym)) return `cuadrado de ${sym.replace(/(?:²|Â²)/,'')}`;
  let m = sym.match(/^([a-z]+)\s*(?:×|Ã—|\*)\s*\1$/);
  if (m) return `cuadrado de ${m[1]} (${m[1]}²)`;
  m = sym.match(/^\(([a-z]+)\s*\+\s*([a-z]+)\)\s*(?:×|Ã—|\*)\s*\(([a-z]+)\s*-\s*([a-z]+)\)$/);
  if (m && m[1] === m[3] && m[2] === m[4]) return `diferencia de cuadrados (${m[1]}² - ${m[2]}²)`;
  m = sym.match(/^([a-z]+)\s*\+\s*\1$/);
  if (m) return `doble de ${m[1]} (2${m[1]})`;
  const terms = sym.split(/\s*\+\s*/);
  if (terms.length >= 3 && terms.every(t => /^[a-z]+$/.test(t.trim()))) return `suma de ${terms.length} variables (${terms.join(' + ')})`;
  m = sym.match(/^([a-z]+)\s*(?:×|Ã—|\*)\s*([a-z]+)$/);
  if (m) return `producto de ${m[1]} y ${m[2]}`;
  return null;
}

// ══════════════════════════════════════════════════════════
// ARCHITECTURE VALIDATION
// ══════════════════════════════════════════════════════════
function validateForArch(op, args, arch) {
  const def = ARCH_DEFS[arch];
  const ALU_OPS = ['ADD','SUB','MUL','DIV','AND','OR','XOR','SHL','SHR'];
  if (!ALU_OPS.includes(op)) return null; // Only validate ALU

  const memTypes = ['var','addr','reg_ind','disp','auto_inc','auto_dec','indexed','base_idx','abs_ind','pc_rel'];

  // Check operand count
  if (def.maxAluOperands === 1 && !def.accumulator) {
    if (args.length > 2) return `[${def.name}] ${op}: máx 1 operando explícito en esta arquitectura.`;
  }
  if (def.maxAluOperands === 2 && args.length > 3) {
    return `[${def.name}] ${op}: máx 2 operandos en esta arquitectura.`;
  }

  // Check memory access in ALU
  if (!def.aluMemAllowed) {
    const memTypes2 = ['var','addr','reg_ind','disp','auto_inc','auto_dec','indexed','base_idx','abs_ind','pc_rel'];
    for (let i=1; i<args.length; i++) {
      const o = resolveOperand(args[i]);
      if (memTypes2.includes(o.type)) {
        return `[RISC] ${op}: operando "${args[i]}" accede a memoria directamente. En RISC, primero hacé LOAD.`;
      }
    }
  }

  return null; // Valid
}

// ══════════════════════════════════════════════════════════
// MEMORY HELPERS
// ══════════════════════════════════════════════════════════
function memIdx(addr) { return addr - MEM_BASE; }
function readMem(addr) { const i = memIdx(addr); return (i >= 0 && i < MEM_SIZE) ? mem[i] : 0; }
function writeMem(addr, val) {
  const i = memIdx(addr);
  if (i >= 0 && i < MEM_SIZE) {
    mem[i] = val & 0xFFFF;
    modifiedMem.add(addr);
  }
}

// ── Two's complement: convierte valor unsigned 16-bit a signed ──
// Si el bit 15 está seteado, el número es negativo en complemento a 2.
// Ej: 0xFFFF = 65535 unsigned → -1 signed
//     0x8000 = 32768 unsigned → -32768 signed
function toSigned16(val) {
  val = val & 0xFFFF;
  return (val & 0x8000) ? val - 0x10000 : val;
}

// Formatea un valor de 16-bit mostrando ambas representaciones cuando es negativo
// Ej: 65535 → "-1 (0xFFFF)" / 5 → "5"
function fmtVal(val) {
  val = val & 0xFFFF;
  const signed = toSigned16(val);
  if (signed < 0) {
    return `${signed} <span class="val-unsigned" title="Unsigned: ${val} | Complemento a 2: ${val.toString(16).toUpperCase().padStart(4,'0')}">(${val.toString(16).toUpperCase().padStart(4,'0')})</span>`;
  }
  return String(val);
}

// Versión sin HTML (para mensajes de texto)
function fmtValPlain(val) {
  val = val & 0xFFFF;
  const signed = toSigned16(val);
  return signed < 0 ? `${signed} (0x${val.toString(16).toUpperCase().padStart(4,'0')})` : String(val);
}
function addrOfVar(name) { return vars[name.toLowerCase()] ?? null; }
function varAtAddr(addr) { return Object.entries(vars).find(([,a]) => a===addr)?.[0] ?? null; }

function randomizeMem() {
  mem = mem.map(() => Math.floor(Math.random()*200)+1);
  // ensure vars have reasonable non-zero values
  Object.values(vars).forEach(a => writeMem(a, Math.floor(Math.random()*20)+1));
  modifiedMem.clear();
  regs = createRegs();
  modifiedRegs.clear(); highlightedRegs.clear(); highlightedMem.clear();
  renderMemGrid(); renderRegs(); renderVarBindings();
}

function resetAll() {
  mem.fill(0);
  // Restore default vars
  vars = { a: MEM_BASE+0, b: MEM_BASE+2, c: MEM_BASE+4, d: MEM_BASE+6 };
  varNames = ['a','b','c','d'];
  writeMem(vars.a, 8); writeMem(vars.b, 5); writeMem(vars.c, 0); writeMem(vars.d, 3);
  for (let i = 4; i < MEM_SIZE; i++) mem[i] = Math.floor(Math.random()*50);
  regs = createRegs();
  stack = [];
  modifiedRegs.clear(); highlightedRegs.clear(); modifiedMem.clear(); highlightedMem.clear();
  renderMemGrid(); renderRegs(); renderVarBindings();
}

// ══════════════════════════════════════════════════════════
// RENDER SIDEBAR
// ══════════════════════════════════════════════════════════
// renderVarBindings is defined above in VARIABLE MANAGEMENT section

function renderMemGrid() {
  const grid = document.getElementById('mem-grid');
  let html = '';
  for (let i = 0; i < MEM_SIZE; i++) {
    const addr = MEM_BASE + i;
    const val = mem[i];
    const vname = varAtAddr(addr);
    const isHL = highlightedMem.has(addr);
    const isMod = modifiedMem.has(addr);
    const isVar = vname !== null;
    const rowCls = isHL ? 'highlighted' : isMod ? 'modified' : isVar ? 'var-row-mem' : '';
    const addrCls = isVar ? 'var-addr' : isHL ? 'highlight-addr' : '';
    const byteCls = isHL ? 'highlighted' : isMod ? 'modified' : isVar ? 'var-byte' : '';
    html += `<div class="mem-row ${rowCls}" id="mrow-${addr}">
      <span class="mem-addr ${addrCls}">${addr.toString(16).padStart(2,'0').toUpperCase()}</span>
      <span class="mem-byte ${byteCls}" id="mbyte-${addr}">${fmtVal(val)}</span>
      ${isVar ? `<span class="mem-label">${vname}</span>` : ''}
    </div>`;
  }
  grid.innerHTML = html;
}

function renderRegs() {
  const grid = document.getElementById('reg-grid');
  const def = ARCH_DEFS[currentArch];
  const isAcc = !!def.accumulator;
  const isStack = !!def.stackBased;
  grid.innerHTML = Object.entries(regs).map(([n, v]) => {
    const isMod = modifiedRegs.has(n);
    const isHL  = highlightedRegs.has(n);
    const label = (isAcc && n === 'R0') ? 'ACC' : n;
    const extra = (isAcc && n === 'R0') ? ' style="font-size:9px;opacity:0.5;margin-left:2px"' : '';
    return `<div class="reg-item ${isMod?'modified':''} ${isHL?'highlighted':''}" id="reg-item-${n}">
      <span class="reg-n">${label}${isAcc && n==='R0' ? `<span${extra}>=R0</span>` : ''}</span>
      <span class="reg-v" id="regv-${n}">${fmtVal(v)}</span>
    </div>`;
  }).join('');

  // Stack display for addr0
  const stackEl = document.getElementById('stack-display');
  const stackGrid = document.getElementById('stack-grid');
  if (stackEl) {
    stackEl.style.display = isStack ? 'block' : 'none';
    if (isStack && stackGrid) {
      if (stack.length === 0) {
        stackGrid.innerHTML = `<div style="color:var(--text3);font-size:10px;padding:4px">pila vacía</div>`;
      } else {
        stackGrid.innerHTML = [...stack].reverse().map((v, i) => {
          const isTOS = i === 0;
          return `<div style="display:flex;align-items:center;gap:6px;padding:2px 4px;${isTOS?'background:rgba(224,108,117,0.1);border-radius:3px':''}">
            <span style="font-size:9px;color:${isTOS?'var(--pink)':'var(--text3)'};width:28px">${isTOS?'TOS →':'   '}</span>
            <span style="background:var(--bg3);border:1px solid ${isTOS?'var(--pink)':'var(--border)'};border-radius:3px;padding:2px 8px;color:${isTOS?'var(--pink)':'var(--text)'}">${v}</span>
          </div>`;
        }).join('');
      }
    }
  }
}

function flashMem(addr) {
  const el = document.getElementById(`mbyte-${addr}`);
  if (!el) return;
  el.classList.add('modified');
  setTimeout(() => renderMemGrid(), 800);
}

function highlightMem(addrs) {
  highlightedMem = new Set(addrs);
  renderMemGrid();
}
function highlightReg(regsArr) {
  highlightedRegs = new Set(regsArr);
  renderRegs();
}

// ══════════════════════════════════════════════════════════
// INSTRUCTION EXECUTOR (shared between exercise & sandbox)
// ══════════════════════════════════════════════════════════
function resolveOperand(tok) {
  tok = tok.trim().replace(',','');
  // Immediate #N
  if (tok.startsWith('#')) return { type:'imm', val: parseInt(tok.slice(1)) };
  // Register
  if (/^R[0-7]$/i.test(tok)) return { type:'reg', name:tok.toUpperCase(), val: regs[tok.toUpperCase()] };

  // ── Auto-incremento: (Ri)+  →  M[Ri], luego Ri++ ──
  const autoIncM = tok.match(/^\(R([0-7])\)\+$/i);
  if (autoIncM) {
    const rn = 'R'+autoIncM[1];
    const addr = regs[rn];
    const val = readMem(addr);
    regs[rn] = (regs[rn] + 1) & 0xFFFF;
    return { type:'auto_inc', reg:rn, addr, val, sideEffect:`${rn}++ → ${regs[rn]}` };
  }

  // ── Auto-decremento: -(Ri)  →  --Ri, luego M[Ri] ──
  const autoDecM = tok.match(/^-\(R([0-7])\)$/i);
  if (autoDecM) {
    const rn = 'R'+autoDecM[1];
    regs[rn] = (regs[rn] - 1 + 0x10000) & 0xFFFF;
    const addr = regs[rn];
    const val = readMem(addr);
    return { type:'auto_dec', reg:rn, addr, val, sideEffect:`--${rn} → ${regs[rn]}` };
  }

  // ── PC Relativo: PC+offset o PC(offset) ──
  const pcRelM = tok.match(/^PC(?:\+|-)(\d+)$/i) || tok.match(/^PC\(([+-]?\d+)\)$/i);
  if (pcRelM) {
    // PC is not tracked in this simulator; treat as a conceptual address = offset value
    const offset = parseInt(pcRelM[1]);
    return { type:'pc_rel', offset, addr: offset, val: readMem(offset) };
  }

  // ── Indirecto: (Ri) → M[Ri] ──
  if (/^\(R[0-7]\)$/i.test(tok)) {
    const rn = tok.slice(1,-1).toUpperCase();
    const addr = regs[rn];
    return { type:'reg_ind', reg:rn, addr, val: readMem(addr) };
  }

  // ── Indirecto absoluto: (addr) o (0xNN) ──
  const absIndM = tok.match(/^\((\d+|0x[0-9a-f]+)\)$/i);
  if (absIndM) {
    const ptr = /^0x/i.test(absIndM[1]) ? parseInt(absIndM[1],16) : parseInt(absIndM[1]);
    const addr = readMem(ptr); // double indirection
    return { type:'abs_ind', ptr, addr, val: readMem(addr) };
  }

  // ── Desplazamiento: N(Ri) — base+offset con registro base ──
  const dispM = tok.match(/^(-?\d+)\(R([0-7])\)$/i);
  if (dispM) {
    const disp = parseInt(dispM[1]);
    const rn = 'R'+dispM[2];
    const addr = regs[rn] + disp;
    return { type:'disp', reg:rn, disp, addr, val: readMem(addr) };
  }

  // ── Indexado: addr(Ri) — dirección fija + registro índice ──
  // Ej: 0x100(R3) o 256(R3)
  const idxM = tok.match(/^(0x[0-9a-f]+|\d+)\(R([0-7])\)$/i);
  if (idxM) {
    const base = /^0x/i.test(idxM[1]) ? parseInt(idxM[1],16) : parseInt(idxM[1]);
    const rn = 'R'+idxM[2];
    const addr = base + regs[rn];
    return { type:'indexed', base, reg:rn, addr, val: readMem(addr) };
  }

  // ── Base-Indexado: Ri(Rj) — dos registros ──
  // Ej: R1(R2) → M[R1 + R2]
  const baseIdxM = tok.match(/^R([0-7])\(R([0-7])\)$/i);
  if (baseIdxM) {
    const rb = 'R'+baseIdxM[1];
    const ri = 'R'+baseIdxM[2];
    const addr = regs[rb] + regs[ri];
    return { type:'base_idx', regBase:rb, regIdx:ri, addr, val: readMem(addr) };
  }

  // Variable name
  const va = addrOfVar(tok);
  if (va !== null) return { type:'var', name:tok.toLowerCase(), addr:va, val: readMem(va) };
  // Hex address 0xNN
  if (/^0x[0-9a-f]+$/i.test(tok)) {
    const addr = parseInt(tok,16);
    return { type:'addr', addr, val: readMem(addr) };
  }
  // Decimal address
  if (/^\d+$/.test(tok)) {
    const addr = parseInt(tok);
    return { type:'addr', addr, val: readMem(addr) };
  }
  return { type:'unknown', raw:tok };
}

// Returns {ok, msg, memWrites, regWrites, explain, mathExpr}
function executeInstruction(line) {
  line = line.trim();
  if (!line || line.startsWith(';')) return { ok:true, msg:null };
  // Strip inline comment
  const commentIdx = line.indexOf(';');
  const comment = commentIdx >= 0 ? line.slice(commentIdx+1).trim() : '';
  if (commentIdx >= 0) line = line.slice(0, commentIdx).trim();
  if (!line) return { ok:true, msg:null };

  const tokens = line.split(/\s+/);
  let op = tokens[0].toUpperCase();
  const args = tokens.slice(1).join(' ').split(',').map(t=>t.trim()).filter(Boolean);

  // ── ALIAS / EQUIVALENCES (case-insensitive, cross-architecture) ──
  // Note: toUpperCase() already handled above, so these are all uppercase keys
  const isOcunsArch = !!ARCH_DEFS[currentArch]?.ocuns;
  const OP_ALIASES = {
    'LD': 'LOAD',
    // LDA: stays LDA — for ocuns handled natively; for others falls to LOAD handler
    'ST': 'STORE',
    'IADD': 'ADD',
    // LSH/RSH are OCUNS mnemonics; map to SHL/SHR in non-OCUNS archs
    'LSH': isOcunsArch ? 'LSH' : 'SHL',
    'RSH': isOcunsArch ? 'RSH' : 'SHR',
  };
  if (!isOcunsArch) {
    OP_ALIASES['MPY'] = 'MUL';
    OP_ALIASES['IMUL'] = 'MUL';
    OP_ALIASES['MULT'] = 'MUL';
  }
  if (OP_ALIASES[op]) op = OP_ALIASES[op];

  const result = { ok:false, op, args, memWrites:[], regWrites:[], readAddrs:[], readRegs:[], comment };

  try {
    const def = ARCH_DEFS[currentArch];
    const isAcc = !!def.accumulator; // addr1: fully implicit ACC
    const isStack = !!def.stackBased; // addr0: stack-based

    // ── ALU HELPER (shared by all arch handlers) ──
    function alu(a,b,op) {
      switch(op) {
        case 'ADD': return (a+b)&0xFFFF;
        case 'SUB': return (a-b+65536)&0xFFFF;
        case 'MUL': return (a*b)&0xFFFF;
        case 'DIV': return b===0 ? 0 : Math.floor(a/b);
        case 'AND': return a&b;
        case 'OR':  return a|b;
        case 'XOR': return a^b;
        case 'SHL': return (a<<b)&0xFFFF;
        case 'SHR': return (a>>b)&0xFFFF;
        default: return a;
      }
    }

        // ── STACK-BASED ARCHITECTURE (0-dir) ──
    if (isStack) {
      const ALU_OPS0 = ['ADD','SUB','MUL','DIV','AND','OR','XOR','SHL','SHR'];      if (op === 'PUSH') {
        if (args.length < 1) return {...result, err:`PUSH necesita 1 operando: PUSH var`};
        const src = resolveOperand(args[0]);
        if (src.type === 'unknown') return {...result, err:`Operando desconocido: "${args[0]}"`};
        const val = src.val;
        stack.push(val);
        if (src.addr !== undefined) result.readAddrs = [src.addr];
        result.msg = `PUSH ${src.type==='var'?src.name:val} → pila[${stack.length-1}] = ${val}  ┃ prof=${stack.length}`;
        result.explain = `[0-dir] PUSH: carga ${src.type==='var'?src.name:val}=${val} en la cima de la pila. Profundidad de pila: ${stack.length} elemento(s).`;
        result.mathExpr = `stack.push(${src.type==='var'?src.name:val} = ${val})`;
        result.ok = true;
      } else if (op === 'POP') {
        if (stack.length === 0) return {...result, err:`POP: la pila está vacía`};
        if (args.length < 1) return {...result, err:`POP necesita 1 destino: POP var`};
        const dst = resolveOperand(args[0]);
        const addr = dst.addr ?? addrOfVar(args[0]);
        if (addr === null || addr === undefined) return {...result, err:`Destino desconocido en POP: "${args[0]}"`};
        const val = stack.pop();
        writeMem(addr, val);
        result.memWrites = [{addr, val}];
        result.msg = `POP → ${args[0]} = ${val}  ┃ prof=${stack.length}`;
        result.explain = `[0-dir] POP: extrae ${val} de la cima de la pila y lo guarda en ${args[0]}.`;
        result.mathExpr = `${args[0]} := stack.pop() = ${val}`;
        result.ok = true;
      } else if (op === 'DUP') {
        if (stack.length === 0) return {...result, err:`DUP: la pila está vacía`};
        const val = stack[stack.length-1];
        stack.push(val);
        result.msg = `DUP: TOS=${val} duplicado  ┃ prof=${stack.length}`;
        result.explain = `[0-dir] DUP: duplica el tope de pila (TOS=${val}). Profundidad ahora: ${stack.length}.`;
        result.ok = true;
      } else if (op === 'SWAP') {
        if (stack.length < 2) return {...result, err:`SWAP: se necesitan al menos 2 elementos en pila`};
        const a2 = stack.pop(), b2 = stack.pop();
        stack.push(a2); stack.push(b2);
        result.msg = `SWAP: TOS(${b2}) ↔ TOS-1(${a2})  ┃ prof=${stack.length}`;
        result.explain = `[0-dir] SWAP: intercambia TOS y TOS-1. Profundidad: ${stack.length}.`;
        result.ok = true;
      } else if (ALU_OPS0.includes(op)) {
        if (stack.length < 2) return {...result, err:`[0-dir] ${op}: se necesitan 2 operandos en la pila (hay ${stack.length})`};
        const v2 = stack.pop(), v1 = stack.pop();
        const symMap = {ADD:'+',SUB:'-',MUL:'×',DIV:'÷',AND:'&',OR:'|',XOR:'^',SHL:'<<',SHR:'>>'};
        const res = alu(v1, v2, op);
        stack.push(res);
        result.msg = `${op}: ${v1} ${symMap[op]||op} ${v2} = ${res}  (TOS=${res}) ┃ prof=${stack.length}`;
        result.explain = `[0-dir] ${op}: saca ${v1} y ${v2} de la pila, calcula ${v1} ${symMap[op]||op} ${v2} = ${res}, empuja resultado. Profundidad: ${stack.length}.`;
        result.mathExpr = `stack: ${v1} ${symMap[op]||op} ${v2} = ${res}`;
        result.ok = true;
      } else {
        return {...result, err:`[0-dir] Instrucción desconocida: "${op}". Usá: PUSH var, POP var, ADD, SUB, MUL/MPY, DIV, AND, OR, XOR, SHL, SHR, DUP, SWAP`};
      }
      return result;
    }

    // ── 0CUNS ISA EXECUTOR ──
    if (def.ocuns) {
      function aluOcuns(a,b,op) {
        switch(op) {
          case 'ADD': return (a+b)&0xFFFF;
          case 'SUB': return (a-b+65536)&0xFFFF;
          case 'AND': return a&b;
          case 'XOR': return a^b;
          case 'LSH': case 'LDA_SHIFT': return (a<<b)&0xFFFF;
          case 'RSH': return (a>>>b)&0xFFFF;
          default: return a;
        }
      }
      // Resolve 0CUNS register: R0-R15
      function ocunsReg(tok) {
        const m = tok?.trim().match(/^R(\d+)$/i);
        if (!m) return null;
        const n = parseInt(m[1], 10);
        if (n < 0 || n > 15) return null;
        return 'R' + n;
      }
      // Resolve offset(Rx) addressing
      function ocunsAddr(tok) {
        const m = tok?.trim().match(/^(-?\d+|0x[0-9a-f]+)\(R(\d+)\)$/i);
        if (!m) return null;
        const offset = parseInt(m[1], /^0x/i.test(m[1]) ? 16 : 10);
        const rnNum = parseInt(m[2], 10);
        if (rnNum < 0 || rnNum > 15) return null;
        const rn = 'R' + rnNum;
        const base = regs[rn] || 0;
        return { addr: base + offset, reg: rn, offset };
      }
      function parseOcunsImm(tok) {
        if (!tok) return NaN;
        const imm = tok.trim();
        if (/^0x[0-9a-f]+$/i.test(imm)) return parseInt(imm, 16);
        if (/^[0-9a-f]+h$/i.test(imm)) return parseInt(imm.slice(0,-1), 16);
        if (/^-?\d+$/.test(imm)) return parseInt(imm, 10);
        if (/^[0-9a-f]+$/i.test(imm)) return parseInt(imm, 16);
        return NaN;
      }

      if (op === 'LDA') {
        // lda Rd, imm  → R[d] = imm
        if (args.length < 2) return {...result, err:`lda: se necesita lda Rd, valor`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`lda: registro inválido "${args[0]}" (usá R0–R15)`};
        const imm = parseOcunsImm(args[1]);
        if (isNaN(imm)) return {...result, err:`lda: inmediato inválido "${args[1]}"`};
        regs[rd] = imm & 0xFFFF;
        result.regWrites = [{reg:rd, val:regs[rd]}];
        result.msg = `[0CUNS] lda ${rd} ← ${regs[rd]}  (Formato II: opcode=8, d=${rd}, addr=${regs[rd]})`;
        result.explain = `[0CUNS] lda: carga el valor inmediato ${regs[rd]} en el registro ${rd}. Instrucción Formato II: solo opcode + destino + constante de 8 bits.`;
        result.mathExpr = `${rd} := ${regs[rd]}`;
        result.ok = true;
      } else if (op === 'LOAD') {
        // load Rd, offset(Rs)  → R[d] = MEM[R[s] + offset]
        if (args.length < 2) return {...result, err:`load: se necesita load Rd, offset(Rs)`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`load: registro destino inválido`};
        const mem_addr = ocunsAddr(args[1]);
        if (!mem_addr) return {...result, err:`load: modo de direccionamiento inválido. Usá: load Rd, offset(Rs)  ej: load R2, 0(R1)`};
        const val = readMem(mem_addr.addr);
        regs[rd] = val;
        result.regWrites = [{reg:rd, val}];
        result.readAddrs = [mem_addr.addr];
        result.msg = `[0CUNS] load ${rd} ← MEM[${mem_addr.reg}(${regs[mem_addr.reg]})+${mem_addr.offset}] = MEM[${mem_addr.addr}] = ${val}`;
        result.explain = `[0CUNS] load: carga el valor de memoria en dirección ${mem_addr.reg}+${mem_addr.offset} = ${mem_addr.addr} en ${rd}. Formato I: R[d] ← mem[R[s] + offset].`;
        result.mathExpr = `${rd} := MEM[${mem_addr.addr}] = ${val}`;
        result.ok = true;
      } else if (op === 'STORE') {
        // store Rs, offset(Rd)  → MEM[R[d] + offset] = R[s]
        if (args.length < 2) return {...result, err:`store: se necesita store Rs, offset(Rd)`};
        const rs = ocunsReg(args[0]);
        if (!rs) return {...result, err:`store: registro fuente inválido`};
        const mem_addr = ocunsAddr(args[1]);
        if (!mem_addr) return {...result, err:`store: modo de direccionamiento inválido. Usá: store Rs, offset(Rd)  ej: store R3, 4(R1)`};
        const val = regs[rs] || 0;
        writeMem(mem_addr.addr, val);
        result.memWrites = [{addr:mem_addr.addr, val}];
        result.readRegs = [rs];
        const vname = varAtAddr(mem_addr.addr);
        result.msg = `[0CUNS] store MEM[${mem_addr.addr}]${vname?'='+vname:''} ← ${rs} = ${val}`;
        result.explain = `[0CUNS] store: escribe ${rs}=${val} en memoria dirección ${mem_addr.addr}. Formato I: mem[R[d]+offset] ← R[s].`;
        result.mathExpr = (vname ? vname : `MEM[${mem_addr.addr}]`) + ` := ${rs} (= ${val})`;
        result.ok = true;
      } else if (['ADD','SUB','AND','XOR','LSH','RSH'].includes(op)) {
        // OP Rd, Rs, Rt  → R[d] = R[s] OP R[t]  (Formato I)
        if (args.length < 3) return {...result, err:`${op.toLowerCase()}: se necesitan 3 registros: ${op.toLowerCase()} Rd, Rs, Rt`};
        const rd = ocunsReg(args[0]), rs = ocunsReg(args[1]), rt = ocunsReg(args[2]);
        if (!rd||!rs||!rt) return {...result, err:`${op.toLowerCase()}: registro inválido (usá R0–R15)`};
        const v1 = regs[rs]||0, v2 = regs[rt]||0;
        const res = aluOcuns(v1, v2, op);
        regs[rd] = res;
        result.regWrites = [{reg:rd, val:res}];
        result.readRegs = [rs, rt];
        const symOp2 = {ADD:'+',SUB:'-',AND:'AND',XOR:'XOR',LSH:'<<',RSH:'>>'}[op];
        result.msg = `[0CUNS] ${op.toLowerCase()} ${rd} ← ${rs}(${v1}) ${symOp2} ${rt}(${v2}) = ${res}  (Formato I)`;
        result.explain = `[0CUNS] ${op.toLowerCase()}: R[${rd}] = R[${rs}] ${symOp2} R[${rt}] = ${v1} ${symOp2} ${v2} = ${res}. Formato I: 4 campos de 4 bits.`;
        result.mathExpr = `${rd} := ${rs}(${v1}) ${symOp2} ${rt}(${v2}) = ${res}`;
        result.ok = true;
      } else if (op === 'INC') {
        if (args.length < 1) return {...result, err:`inc: se necesita inc Rd`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`inc: registro inválido`};
        const prev = regs[rd]||0;
        const res = (prev + 1) & 0xFFFF;
        regs[rd] = res;
        result.regWrites = [{reg:rd, val:res}];
        result.msg = `[0CUNS] inc ${rd} ← ${rd}(${prev}) + 1 = ${res}  (Formato III)`;
        result.explain = `[0CUNS] inc: incrementa ${rd} en 1. Formato III: solo opcode + registro destino.`;
        result.mathExpr = `${rd} := ${rd} + 1 = ${res}`;
        result.ok = true;
      } else if (op === 'DEC') {
        if (args.length < 1) return {...result, err:`dec: se necesita dec Rd`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`dec: registro inválido`};
        const prev = regs[rd]||0;
        const res = (prev - 1 + 65536) & 0xFFFF;
        regs[rd] = res;
        result.regWrites = [{reg:rd, val:res}];
        result.msg = `[0CUNS] dec ${rd} ← ${rd}(${prev}) - 1 = ${res}  (Formato III)`;
        result.explain = `[0CUNS] dec: decrementa ${rd} en 1. Formato III: solo opcode + registro destino.`;
        result.mathExpr = `${rd} := ${rd} - 1 = ${res}`;
        result.ok = true;
      } else if (op === 'JZ') {
        if (args.length < 2) return {...result, err:`jz: se necesita jz Rd, offset`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`jz: registro inválido "${args[0]}"`};
        const val = regs[rd]||0;
        const taken = val === 0;
        result.msg = `[0CUNS] jz: ${rd}=${val} ${taken?'== 0 → salto TOMADO':'≠ 0 → salto NO tomado'}`;
        result.explain = `[0CUNS] jz (jump if zero): si ${rd}==0 → PC = ${args[1]}. Actualmente ${rd}=${val}, salto ${taken?'tomado':'no tomado'}. Formato II.`;
        result.ok = true;
      } else if (op === 'JG') {
        if (args.length < 2) return {...result, err:`jg: se necesita jg Rd, offset`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`jg: registro inválido "${args[0]}"`};
        const val = toSigned16(regs[rd]||0);
        const taken = val > 0;
        result.msg = `[0CUNS] jg: ${rd}=${val} ${taken?'> 0 → salto TOMADO':'≤ 0 → salto NO tomado'}`;
        result.explain = `[0CUNS] jg (jump if greater): si ${rd}>0 → PC = ${args[1]}. Actualmente ${rd}=${val}, salto ${taken?'tomado':'no tomado'}. Formato II.`;
        result.ok = true;
      } else if (op === 'JMP') {
        if (args.length < 1) return {...result, err:`jmp: se necesita jmp Rd`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`jmp: registro inválido "${args[0]}"`};
        const addr = regs[rd]||0;
        result.msg = `[0CUNS] jmp: salto a dirección ${rd}=${addr} (Formato III)`;
        result.explain = `[0CUNS] jmp: PC ← R[d] = ${addr}. Salto incondicional por registro. Formato III.`;
        result.ok = true;
      } else if (op === 'CALL') {
        if (args.length < 2) return {...result, err:`call: se necesita call Rd, addr`};
        const rd = ocunsReg(args[0]);
        if (!rd) return {...result, err:`call: registro inválido "${args[0]}"`};
        result.msg = `[0CUNS] call: ${rd} ← PC+1 (dirección retorno), PC ← ${args[1]} (Formato II)`;
        result.explain = `[0CUNS] call: guarda PC+1 en ${rd} y salta a ${args[1]}. Similar a una llamada de función.`;
        result.ok = true;
      } else if (op === 'HLT') {
        result.msg = `[0CUNS] hlt: CPU detenida (Formato III, opcode=F)`;
        result.explain = `[0CUNS] hlt: detiene la ejecución de la CPU. Siempre la última instrucción de un programa 0CUNS.`;
        result.ok = true;
      } else {
        return {...result, err:`[0CUNS] Instrucción desconocida: "${op}". Las 16 ops son — F-I: add sub and xor lsh rsh load store · F-II: lda jz jg call · F-III: jmp inc dec hlt. (mpy/mul/div NO existen en 0CUNS)`};
      }
      return result;
    }

        // ── LOAD / LD / LDA (non-ocuns) ──
    // addr1:   LOAD var        → ACC = MEM[var]
    // others:  LOAD Rd, src    → Rd  = src
    // LDA for non-ocuns: load address/immediate (same as LOAD)
    if (op === 'LOAD' || op === 'LD' || op === 'LDA') {
      if (isAcc) {
        if (args.length < 1) return {...result, err:`LOAD (1-dir): necesita 1 operando  →  LOAD var`};
        const src = resolveOperand(args[0]);
        if (src.type === 'unknown') return {...result, err:`Operando desconocido: ${src.raw}`};
        const val = src.val;
        regs['R0'] = val;
        result.regWrites = [{reg:'R0', val}];
        if (src.addr !== undefined) result.readAddrs = [src.addr];
        const label = src.type==='var' ? src.name : src.type==='imm' ? '#'+src.val : `MEM[${src.addr}]`;
        result.msg = `ACC ← ${label} = ${val}`;
        result.explain = `[1-dir] LOAD: ACC = ${label} = ${val}. El Acumulador (R0) recibe el valor — no se escribe explícitamente.`;
        result.mathExpr = `ACC := ${src.type==='var'?src.name:label} (= ${val})`;
        result.ok = true;
      } else {
        if (args.length < 2) return {...result, err:`LOAD necesita 2 argumentos: LOAD Rd, src`};
        const dst = args[0].toUpperCase();
        if (!/^R[0-7]$/.test(dst)) return {...result, err:`Destino inválido: "${dst}". Usá R0-R7`};
        const src = resolveOperand(args[1]);
        if (src.type === 'unknown') return {...result, err:`Operando desconocido: ${src.raw}`};
        const val = src.val;
        regs[dst] = val;
        result.regWrites = [{reg:dst, val}];
        if (src.addr !== undefined) result.readAddrs = [src.addr];
        if (src.reg) result.readRegs = [src.reg];
        let addrStr = src.type==='var' ? `MEM[${src.name}=0x${src.addr.toString(16).toUpperCase()}]`
                    : src.type==='reg_ind' ? `MEM[${src.reg}=${src.addr}]`
                    : src.type==='disp' ? `MEM[${src.reg}+${src.disp}=${src.addr}]`
                    : src.type==='auto_inc' ? `MEM[${src.reg}]  (post-inc: ${src.reg}→${regs[src.reg]})`
                    : src.type==='auto_dec' ? `MEM[${src.reg}]  (pre-dec: ${src.reg}→${regs[src.reg]})`
                    : src.type==='indexed' ? `MEM[${src.base}+${src.reg}=${src.addr}]`
                    : src.type==='base_idx' ? `MEM[${src.regBase}+${src.regIdx}=${src.addr}]`
                    : src.type==='abs_ind' ? `MEM[MEM[${src.ptr}]=${src.addr}]`
                    : src.type==='pc_rel' ? `MEM[PC+${src.offset}=${src.addr}]`
                    : src.type==='addr' ? `MEM[${src.addr}]`
                    : src.type==='imm' ? `#${src.val}`
                    : `${dst}`;
        // Register side-effects from auto-inc/dec
        if (src.type === 'auto_inc' || src.type === 'auto_dec') {
          result.regWrites.push({reg:src.reg, val:regs[src.reg]});
        }
        if (src.reg) result.readRegs = [src.reg];
        result.msg = `${dst} ← ${addrStr} = ${val}`;
        result.explain = `LOAD: ${dst} = ${addrStr} = ${val}`;
        result.mathExpr = src.type==='var' ? `${dst} := ${src.name} (= ${val})` : `${dst} := ${addrStr} (= ${val})`;
        result.ok = true;
      }
    }
    // ── STORE ──
    // addr1:   STORE var       → MEM[var] = ACC
    // others:  STORE Rs, var   → MEM[var] = Rs
    else if (op === 'STORE' || op === 'ST') {
      if (isAcc) {
        if (args.length < 1) return {...result, err:`STORE (1-dir): necesita 1 operando  →  STORE var`};
        const dst = resolveOperand(args[0]);
        if (dst.type === 'unknown') return {...result, err:`Destino desconocido: ${dst.raw}`};
        const addr = dst.addr ?? dst.val;
        const val  = regs['R0'];
        writeMem(addr, val);
        result.memWrites = [{addr, val}];
        result.readRegs  = ['R0'];
        const vname = varAtAddr(addr);
        result.msg = `MEM[${vname??addr}] ← ACC = ${val}`;
        result.explain = `[1-dir] STORE: MEM[${vname??addr}] = ACC = ${val}. El Acumulador se guarda en memoria.`;
        result.mathExpr = (vname ? vname : `MEM[${addr}]`) + ` := ACC (= ${val})`;
        result.ok = true;
      } else {
        if (args.length < 2) return {...result, err:`STORE necesita 2 argumentos: STORE Rs, var`};
        const srcTok = args[0].toUpperCase();
        if (!/^R[0-7]$/.test(srcTok)) return {...result, err:`Fuente inválida: "${srcTok}". Usá R0-R7`};
        const val = regs[srcTok];
        const dst = resolveOperand(args[1]);
        if (dst.type === 'unknown') return {...result, err:`Destino desconocido: ${dst.raw}`};
        const addr = dst.addr ?? dst.val;
        writeMem(addr, val);
        result.memWrites = [{addr, val}];
        result.readRegs = [srcTok];
        const vname = varAtAddr(addr);
        result.msg = `MEM[0x${addr.toString(16).toUpperCase()}]${vname?'='+vname:''} ← ${srcTok} = ${val}`;
        result.explain = `STORE: MEM[${vname??addr}] = ${srcTok} = ${val}`;
        result.mathExpr = vname ? `${vname} := ${srcTok} (= ${val})` : `MEM[${addr}] := ${srcTok} (= ${val})`;
        result.ok = true;
      }
    }
    // ── MOV ──
    // addr1:   MOV #n / var    → ACC = n / MEM[var]
    // others:  MOV Rd, src
    else if (op === 'MOV') {
      if (isAcc) {
        if (args.length < 1) return {...result, err:`MOV (1-dir): necesita 1 operando  →  MOV #n`};
        const src = resolveOperand(args[0]);
        if (src.type === 'unknown') return {...result, err:`Operando desconocido: ${src.raw}`};
        let val;
        if (src.type === 'imm') val = src.val;
        else if (src.type === 'reg') val = regs[src.name];
        else val = src.val;
        regs['R0'] = val;
        result.regWrites = [{reg:'R0', val}];
        result.msg = `ACC ← ${src.type==='imm'?'#'+src.val:src.raw} = ${val}`;
        result.explain = `[1-dir] MOV: ACC = ${val}. Carga un valor inmediato en el Acumulador.`;
        result.mathExpr = `ACC := ${val}`;
        result.ok = true;
      } else {
        if (args.length < 2) return {...result, err:`MOV necesita 2 argumentos: MOV Rd, src`};
        const dst = args[0].toUpperCase();
        if (!/^R[0-7]$/.test(dst)) return {...result, err:`Destino inválido: "${dst}". Usá R0-R7`};
        const src = resolveOperand(args[1]);
        if (src.type === 'unknown') return {...result, err:`Operando desconocido: ${src.raw}`};
        let val;
        if (src.type === 'imm') val = src.val;
        else if (src.type === 'reg') val = regs[src.name];
        else val = src.val;
        regs[dst] = val;
        result.regWrites = [{reg:dst,val}];
        result.msg = `${dst} ← ${src.type==='imm'?'#'+src.val:src.type==='reg'?src.name:src.val}  = ${val}`;
        result.explain = `MOV: ${dst} = ${val}`;
        result.mathExpr = `${dst} := ${src.type==='reg'?src.name:src.val} (= ${val})`;
        result.ok = true;
      }
    }
    // ── ALU: ADD/SUB/MUL/MPY/DIV/AND/OR/XOR/SHL/SHR ──
    else if (['ADD','SUB','MUL','DIV','AND','OR','XOR','SHL','SHR'].includes(op)) {

      const sym = {ADD:'+',SUB:'-',MUL:'×',DIV:'÷',AND:'AND',OR:'OR',XOR:'XOR',SHL:'<<',SHR:'>>'}[op];

      // ── addr1: OP src → ACC = ACC OP src  (1 explicit operand, ACC implicit) ──
      if (isAcc) {
        if (args.length < 1) return {...result, err:`${op} (1-dir): necesita 1 operando  →  ${op} var / #n`};
        // Validate: no register dest written explicitly
        if (/^R[0-7]$/i.test(args[0])) return {...result, err:`[1-dir] ${op}: no se escribe un registro explícito. Sintaxis: ${op} var  (el destino es ACC implícito)`};
        const src = resolveOperand(args[0]);
        if (src.type === 'unknown') return {...result, err:`Operando desconocido: ${src.raw}`};
        const accVal = regs['R0'];
        const v2 = src.type==='reg' ? regs[src.name] : src.val;
        const res = alu(accVal, v2, op);
        regs['R0'] = res;
        result.regWrites = [{reg:'R0', val:res}];
        if (src.addr !== undefined) result.readAddrs = [src.addr];
        const srcLabel = src.type==='var' ? src.name : src.type==='imm' ? '#'+src.val : v2;
        result.msg = `ACC ← ACC(${accVal}) ${sym} ${srcLabel}(${v2}) = ${res}`;
        result.explain = `[1-dir] ${op}: ACC = ACC ${sym} ${srcLabel} = ${accVal} ${sym} ${v2} = ${res}. Acumulador es siempre destino y primer fuente implícitos.`;
        result.mathExpr = `ACC := ACC(${accVal}) ${sym} ${srcLabel}(${v2})  =  ${res}`;
        result.ok = true;
      }
      // ── addr1_5 / addr2: OP Rd, src → Rd = Rd OP src (destructive) ──
      else if (def.maxAluOperands === 2 || def.selfModify) {
        if (args.length < 2) return {...result, err:`${op} necesita 2 argumentos: ${op} Rdest, src`};
        if (args.length > 2) return {...result, err:`[${def.name}] ${op} acepta exactamente 2 operandos: ${op} Rdest, src`};
        const dst = args[0].toUpperCase();
        if (!/^R[0-7]$/.test(dst)) return {...result, err:`Destino inválido: "${dst}". Usá R0-R7`};
        const src = resolveOperand(args[1]);
        if (src.type === 'unknown') return {...result, err:`Operando desconocido: ${src.raw}`};
        const v1 = regs[dst];
        const v2 = src.type==='reg' ? regs[src.name] : src.val;
        const res = alu(v1, v2, op);
        regs[dst] = res;
        result.regWrites = [{reg:dst, val:res}];
        if (src.addr !== undefined) result.readAddrs = [src.addr];
        const srcLabel = src.type==='var'?src.name : src.type==='reg'?src.name : v2;
        result.msg = `${dst} ← ${dst}(${v1}) ${sym} ${srcLabel}(${v2}) = ${res}`;
        result.explain = `[${def.name}] ${op}: ${dst} = ${dst}(${v1}) ${sym} ${srcLabel}(${v2}) = ${res}. Destino también es primer fuente (destructivo).`;
        result.mathExpr = `${dst} := ${dst}(${v1}) ${sym} ${srcLabel}(${v2})  =  ${res}`;
        result.ok = true;
      }
      // ── RISC / CISC / addr3: OP Rd, src1, src2 ──
      else {
        if (args.length < 2) return {...result, err:`${op} necesita al menos 2 argumentos: ${op} Rdest, src1, src2`};
        const dst = args[0].toUpperCase();
        if (!/^R[0-7]$/.test(dst)) return {...result, err:`Destino inválido: "${dst}". Usá R0-R7`};

        let s1, s2;
        if (args.length === 2) {
          if (currentArch === 'risc') return {...result, err:`[RISC] ${op} requiere 3 operandos: ${op} Rdest, Rs1, Rs2`};
          s1 = resolveOperand(dst);
          s2 = resolveOperand(args[1]);
        } else {
          s1 = resolveOperand(args[1]);
          s2 = resolveOperand(args[2]);
        }
        if (s1.type === 'unknown') return {...result, err:`Operando desconocido: ${s1.raw}`};
        if (s2.type === 'unknown') return {...result, err:`Operando desconocido: ${s2.raw}`};

        // RISC restriction: no memory in ALU
        if (currentArch === 'risc') {
          const memTypes = ['var','addr','reg_ind','disp','auto_inc','auto_dec','indexed','base_idx','abs_ind','pc_rel'];
          if (memTypes.includes(s1.type)) return {...result, err:`[RISC] ${op}: "${args[args.length===2?0:1]}" accede a memoria. En RISC, primero hacé LOAD.`};
          if (memTypes.includes(s2.type)) return {...result, err:`[RISC] ${op}: "${args[args.length===2?1:2]}" accede a memoria. En RISC, primero hacé LOAD.`};
        }

        const v1 = s1.type==='reg' ? regs[s1.name] : s1.val;
        const v2 = s2.type==='reg' ? regs[s2.name] : s2.val;
        const res = alu(v1, v2, op);
        regs[dst] = res;
        result.regWrites = [{reg:dst,val:res}];
        if (s1.type==='reg') result.readRegs.push(s1.name);
        if (s2.type==='reg') result.readRegs.push(s2.name);
        if (s1.addr !== undefined) result.readAddrs.push(s1.addr);
        if (s2.addr !== undefined) result.readAddrs.push(s2.addr);

        const l1 = s1.type==='var'?s1.name : s1.type==='reg'?s1.name : v1;
        const l2 = s2.type==='var'?s2.name : s2.type==='reg'?s2.name : v2;
        result.msg = `${dst} ← ${l1}(${v1}) ${sym} ${l2}(${v2}) = ${res}`;
        result.explain = `[${def.name}] ${op}: ${dst} = ${l1}(${v1}) ${sym} ${l2}(${v2}) = ${res}`;
        result.mathExpr = `${dst} := ${l1} ${sym} ${l2}  =  ${v1} ${sym} ${v2}  =  ${res}`;
        result.ok = true;
      }
    }
    // Unknown
    else {
      let hint;
      if (def.ocuns) {
        hint = `[0CUNS] Instrucción desconocida: "${op}". Usá: lda Rd,imm | load Rd,n(Rs) | store Rs,n(Rd) | add/sub/and/xor/lsh/rsh Rd,Rs,Rt | inc/dec Rd | jz/jg Rd,offset | jmp Rd | hlt`;
      } else if (isAcc) {
        hint = `Instrucción desconocida: "${op}". En 1-dir usá: LOAD var, STORE var, ADD var, SUB var, MUL var, AND var, OR var, XOR var, SHL #n, SHR #n, MOV #n`;
      } else {
        hint = `Instrucción desconocida: "${op}". Usá: LOAD, STORE, MOV, ADD, SUB, MUL, DIV, AND, OR, XOR, SHL, SHR`;
      }
      return {...result, err: hint};
    }
  } catch(e) {
    return {...result, err:`Error: ${e.message}`};
  }
  return result;
}

