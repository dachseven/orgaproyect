// ══════════════════════════════════════════════════════════
// TAB SWITCHING
// ══════════════════════════════════════════════════════════
function switchTab(name) {
  document.querySelectorAll('.tab-page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  const page = document.getElementById(`tab-${name}`);
  if (page) page.classList.add('active');
  document.querySelectorAll('.tab-btn').forEach(b => {
    const txt = b.textContent.toLowerCase();
    if (name === 'exercise' && txt.includes('ejercicio')) b.classList.add('active');
    if (name === 'sandbox' && txt.includes('sandbox')) b.classList.add('active');
    if (name === 'ops' && txt.includes('tabla')) b.classList.add('active');
    if (name === 'guide' && txt.includes('guía')) b.classList.add('active');
    if (name === 'addrmodes' && txt.includes('modos')) b.classList.add('active');
    if (name === 'stepper' && txt.includes('paso')) b.classList.add('active');
    if (name === 'cpuview' && txt.includes('cpu')) b.classList.add('active');
  });
  if (name === 'ops') renderOpsTable();
  if (name === 'guide') renderGuide();
  if (name === 'addrmodes') {
    renderOCUNSTable();
    if (!document.getElementById('addrmode-viz')?.dataset.modeShown) showAddrMode('directo');
  }
  if (name === 'stepper') {
    const sb = document.getElementById('stepper-arch-badge');
    if (sb) sb.value = currentArch;
    updateSVGRegs(); updateSVGMem();
    if (!stepperStepCount) updateStepperDiagram('', {});
  }
  if (name === 'cpuview') {
    updateSVGRegs(); updateSVGMem();
  }
}

// ══════════════════════════════════════════════════════════
// OPS TABLE
// ══════════════════════════════════════════════════════════
const OPS_DATA = {
  // Memory ops — universal
  LOAD: {
    mnemonic:'LOAD', category:'Memoria',
    formats: {
      risc:    'LOAD Rd, var       ; Rd = MEM[var]',
      cisc:    'LOAD Rd, var       ; Rd = MEM[var]',
      addr1:   'LOAD var           ; ACC = MEM[var]',
      addr1_5: 'LOAD Rd, var       ; Rd = MEM[var]',
      addr2:   'LOAD Rd, var       ; Rd = MEM[var]',
      addr3:   'LOAD Rd, var       ; Rd = MEM[var]',
    },
    effect: 'Rd ← MEM[var]',
    desc: 'Carga un valor desde memoria hacia un registro. En arquitecturas acumuladoras (1 dir.) el destino es siempre el ACC (R0) implícito.',
    modes: ['directo','indirecto (R)','desplazamiento'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  STORE: {
    mnemonic:'STORE', category:'Memoria',
    formats: {
      risc:    'STORE Rs, var      ; MEM[var] = Rs',
      cisc:    'STORE Rs, var      ; MEM[var] = Rs',
      addr1:   'STORE var          ; MEM[var] = ACC',
      addr1_5: 'STORE Rd, var      ; MEM[var] = Rd',
      addr2:   'STORE Rd, var      ; MEM[var] = Rd',
      addr3:   'STORE Rd, var      ; MEM[var] = Rd',
    },
    effect: 'MEM[var] ← Rs',
    desc: 'Escribe el valor de un registro hacia memoria. En 1-dir. siempre escribe el ACC implícito.',
    modes: ['directo','indirecto (R)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  MOV: {
    mnemonic:'MOV', category:'Transferencia',
    formats: {
      risc:    'MOV Rd, Rs / #n    ; Rd = Rs o #n',
      cisc:    'MOV Rd, Rs / #n    ; Rd = Rs o #n',
      addr1:   'MOV #n             ; ACC = #n',
      addr1_5: 'MOV Rd, #n         ; Rd = #n',
      addr2:   'MOV Rd, Rs / #n    ; Rd = Rs o #n',
      addr3:   'MOV Rd, Rs / #n    ; Rd = Rs o #n',
    },
    effect: 'Rd ← Rs | #inmediato',
    desc: 'Copia un valor entre registros o carga un inmediato en un registro. No accede a memoria.',
    modes: ['registro','inmediato'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  ADD: {
    mnemonic:'ADD', category:'ALU',
    formats: {
      risc:    'ADD Rd, Rs1, Rs2   ; Rd = Rs1 + Rs2',
      cisc:    'ADD Rd, src1, src2 ; src puede ser mem',
      addr1:   'ADD var            ; ACC = ACC + MEM[var]',
      addr1_5: 'ADD Rd, src        ; Rd = Rd + src',
      addr2:   'ADD Rd, src        ; Rd = Rd + src',
      addr3:   'ADD Rd, src1, src2 ; Rd = src1 + src2',
    },
    effect: 'Rd ← src1 + src2',
    desc: 'Suma dos operandos. En RISC solo acepta registros. En CISC y addr3 puede usar memoria directamente.',
    modes: ['registro','inmediato (#n)','memoria (CISC/addr3)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  SUB: {
    mnemonic:'SUB', category:'ALU',
    formats: {
      risc:    'SUB Rd, Rs1, Rs2   ; Rd = Rs1 - Rs2',
      cisc:    'SUB Rd, src1, src2',
      addr1:   'SUB var            ; ACC = ACC - MEM[var]',
      addr1_5: 'SUB Rd, src        ; Rd = Rd - src',
      addr2:   'SUB Rd, src        ; Rd = Rd - src',
      addr3:   'SUB Rd, src1, src2',
    },
    effect: 'Rd ← src1 − src2',
    desc: 'Resta dos operandos. El resultado puede ser negativo (se almacena como complemento a 2, 16-bit).',
    modes: ['registro','inmediato','memoria (CISC/addr3)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  MUL: {
    mnemonic:'MUL', category:'ALU',
    formats: {
      risc:    'MUL Rd, Rs1, Rs2',
      cisc:    'MUL Rd, src1, src2',
      addr1:   'MUL var            ; ACC = ACC × MEM[var]',
      addr1_5: 'MUL Rd, src        ; Rd = Rd × src',
      addr2:   'MUL Rd, src        ; Rd = Rd × src',
      addr3:   'MUL Rd, src1, src2',
    },
    effect: 'Rd ← src1 × src2',
    desc: 'Multiplicación entera. Resultado truncado a 16 bits. No hay instrucción de multiplicación en CPU simples (requiere síntesis).',
    modes: ['registro','memoria (CISC)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  DIV: {
    mnemonic:'DIV', category:'ALU',
    formats: {
      risc:    'DIV Rd, Rs1, Rs2   ; Rs2 ≠ 0',
      cisc:    'DIV Rd, src1, src2',
      addr1:   'DIV var',
      addr1_5: 'DIV Rd, src',
      addr2:   'DIV Rd, src',
      addr3:   'DIV Rd, src1, src2',
    },
    effect: 'Rd ← floor(src1 ÷ src2)',
    desc: 'División entera (sin resto). Si el divisor es 0, el resultado es 0 (no hay excepción en este simulador).',
    modes: ['registro','memoria (CISC)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  AND: {
    mnemonic:'AND', category:'Lógica',
    formats: {
      risc:    'AND Rd, Rs1, Rs2   ; bit a bit',
      cisc:    'AND Rd, src1, src2',
      addr1:   'AND var',
      addr1_5: 'AND Rd, src',
      addr2:   'AND Rd, src',
      addr3:   'AND Rd, src1, src2',
    },
    effect: 'Rd ← src1 & src2',
    desc: 'AND bit a bit. Cada bit del resultado es 1 solo si ambos bits de los operandos son 1. Útil para enmascarar bits.',
    modes: ['registro','inmediato','memoria (CISC)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  OR: {
    mnemonic:'OR', category:'Lógica',
    formats: {
      risc:    'OR  Rd, Rs1, Rs2',
      cisc:    'OR  Rd, src1, src2',
      addr1:   'OR  var',
      addr1_5: 'OR  Rd, src',
      addr2:   'OR  Rd, src',
      addr3:   'OR  Rd, src1, src2',
    },
    effect: 'Rd ← src1 | src2',
    desc: 'OR bit a bit. El resultado tiene 1 en cada bit donde al menos uno de los operandos tiene 1. Sirve para activar bits.',
    modes: ['registro','inmediato','memoria (CISC)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  XOR: {
    mnemonic:'XOR', category:'Lógica',
    formats: {
      risc:    'XOR Rd, Rs1, Rs2',
      cisc:    'XOR Rd, src1, src2',
      addr1:   'XOR var',
      addr1_5: 'XOR Rd, src',
      addr2:   'XOR Rd, src',
      addr3:   'XOR Rd, src1, src2',
    },
    effect: 'Rd ← src1 ^ src2',
    desc: 'XOR (OR exclusivo) bit a bit. 1 donde los bits son DIFERENTES. XOR de un valor consigo mismo = 0 (forma rápida de limpiar un registro).',
    modes: ['registro','inmediato','memoria (CISC)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  SHL: {
    mnemonic:'SHL', category:'Desplazamiento',
    formats: {
      risc:    'SHL Rd, Rs, #n     ; Rd = Rs << n',
      cisc:    'SHL Rd, src, #n',
      addr1:   'SHL #n             ; ACC = ACC << n',
      addr1_5: 'SHL Rd, #n         ; Rd = Rd << n',
      addr2:   'SHL Rd, #n         ; Rd = Rd << n',
      addr3:   'SHL Rd, src, #n',
    },
    effect: 'Rd ← src << n  (×2ⁿ)',
    desc: 'Desplazamiento lógico a la izquierda n posiciones. Equivale a multiplicar por 2ⁿ. Los bits que salen por la izquierda se descartan, los de la derecha se rellenan con 0.',
    modes: ['registro','inmediato (n bits)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  SHR: {
    mnemonic:'SHR', category:'Desplazamiento',
    formats: {
      risc:    'SHR Rd, Rs, #n     ; Rd = Rs >> n',
      cisc:    'SHR Rd, src, #n',
      addr1:   'SHR #n             ; ACC = ACC >> n',
      addr1_5: 'SHR Rd, #n         ; Rd = Rd >> n',
      addr2:   'SHR Rd, #n         ; Rd = Rd >> n',
      addr3:   'SHR Rd, src, #n',
    },
    effect: 'Rd ← src >> n  (÷2ⁿ)',
    desc: 'Desplazamiento lógico a la derecha n posiciones. Equivale a dividir por 2ⁿ (entero). Los bits de la izquierda se rellenan con 0.',
    modes: ['registro','inmediato (n bits)'],
    archSupport: { risc:'ok', cisc:'ok', addr1:'ok', addr1_5:'ok', addr2:'ok', addr3:'ok' }
  },
  DUP: {
    mnemonic:'DUP', category:'Pila (0-dir)',
    formats: {
      addr0: 'DUP                ; duplica TOS',
    },
    effect: 'TOS ← TOS  (se empuja una copia)',
    desc: 'Duplica el tope de la pila (TOS). Útil para reutilizar un valor sin hacer PUSH de nuevo. Ej: (a+b)² → DUP + MUL.',
    modes: ['implícito (pila)'],
    archSupport: { addr0:'ok' }
  },
  SWAP: {
    mnemonic:'SWAP', category:'Pila (0-dir)',
    formats: {
      addr0: 'SWAP               ; intercambia TOS y TOS-1',
    },
    effect: 'TOS ↔ TOS-1',
    desc: 'Intercambia los dos elementos del tope de la pila. Cambia el orden de los operandos sin pop/push adicional.',
    modes: ['implícito (pila)'],
    archSupport: { addr0:'ok' }
  },
  PUSH: {
    mnemonic:'PUSH', category:'Pila (0-dir)',
    formats: {
      addr0: 'PUSH var/addr      ; pila ← MEM[var]',
    },
    effect: 'stack.push(MEM[var])',
    desc: 'Carga un valor de memoria y lo empuja al tope de la pila. 1 acceso a memoria.',
    modes: ['directo (var)'],
    archSupport: { addr0:'ok' }
  },
  POP: {
    mnemonic:'POP', category:'Pila (0-dir)',
    formats: {
      addr0: 'POP var            ; MEM[var] ← TOS',
    },
    effect: 'MEM[var] ← stack.pop()',
    desc: 'Extrae el tope de la pila y lo escribe en memoria. 1 acceso a memoria.',
    modes: ['directo (var)'],
    archSupport: { addr0:'ok' }
  },
};

const OP_ALIASES_TABLE = [
  { alias:'LD',   canonical:'LOAD',  desc:'Equivalente a LOAD en todas las arquitecturas. Ej: ld R1, a' },
  { alias:'ST',   canonical:'STORE', desc:'Equivalente a STORE. Ej: st R1, c' },
  { alias:'MPY',  canonical:'MUL',   desc:'Multiplicación — alias clásico (FORTRAN/IBM). Ej: MPY R3, R1, R2' },
  { alias:'LDA',  canonical:'LOAD',  desc:'En 0CUNS: Load Address Immediate (lda Rd, imm). En otras arqs: equivalente a LOAD.' },
  { alias:'MULT', canonical:'MUL',   desc:'Alias adicional para MUL.' },
  { alias:'IMUL', canonical:'MUL',   desc:'Alias entero de MUL (estilo x86).' },
];

const OP_CATEGORIES = ['Memoria','Transferencia','ALU','Lógica','Desplazamiento','Pila (0-dir)'];

function renderOpsTable() {
  const arch = currentArch;
  const def = ARCH_DEFS[arch];
  const container = document.getElementById('ops-table-content');
  if (!container) return;

  const colorMap = {ok:'ok', bad:'bad', '--':'neu'};
  let html = '';

  OP_CATEGORIES.forEach(cat => {
    const ops = Object.values(OPS_DATA).filter(o => o.category === cat);
    if (!ops.length) return;
    // For pila category, always show it regardless of current arch
    if (cat === 'Pila (0-dir)' && arch !== 'addr0') {
      html += `<div class="ops-section-title" style="--arch-accent:#e06c75">Pila / 0-dir — Solo arquitectura de pila</div>`;
      html += `<div style="font-family:var(--mono);font-size:10px;color:var(--text3);padding:10px 14px;border:1px dashed var(--border);border-radius:6px;margin-bottom:14px">Instrucciones de pila disponibles en modo <strong style="color:#e06c75">0 Direcciones (Pila)</strong>: PUSH, POP, DUP, SWAP, ADD, SUB, MUL/MPY, AND, OR, XOR</div>`;
    } else {
    html += `<div class="ops-section-title" style="--arch-accent:${def.color}">${cat}</div>`;
    html += `<table class="ops-table">
      <thead>
        <tr>
          <th style="width:90px">Instrucción</th>
          <th style="width:280px">Formato — ${def.name}</th>
          <th style="width:160px">Efecto simbólico</th>
          <th>Descripción</th>
          <th style="width:120px">Modos de dir.</th>
        </tr>
      </thead>
      <tbody>`;
    ops.forEach(op => {
      const fmt = op.formats[arch] || op.formats[Object.keys(op.formats)[0]] || '';
      const support = op.archSupport[arch] || 'ok';
      html += `<tr>
        <td>
          <div class="op-mnemonic" style="color:${def.color}">${op.mnemonic}</div>
          <div style="margin-top:3px"><span class="op-badge ${colorMap[support]||'ok'}">${def.name}</span></div>
        </td>
        <td><div class="op-format" style="font-size:10px;line-height:1.7;white-space:pre;color:var(--text2)">${escHtml(fmt)}</div></td>
        <td><div class="op-effect">${escHtml(op.effect)}</div></td>
        <td><div class="op-desc">${escHtml(op.desc)}</div></td>
        <td><div style="display:flex;flex-direction:column;gap:3px">${op.modes.map(m=>`<span style="font-family:var(--mono);font-size:9px;color:var(--text3);border:1px solid var(--border2);border-radius:3px;padding:1px 6px;white-space:nowrap">${escHtml(m)}</span>`).join('')}</div></td>
      </tr>`;
    });
    html += `</tbody></table>`;
    } // end else (non-pila-only categories)
  });

  // Addressing modes summary table
  html += `<div class="ops-section-title" style="--arch-accent:${def.color}">Modos de Direccionamiento disponibles</div>`;
  html += `<table class="ops-table">
    <thead><tr><th>Modo</th><th>Sintaxis</th><th>Efecto</th><th>Ejemplo (${def.name})</th><th>Disponible</th></tr></thead>
    <tbody>`;
  const addrModes = [
    { name:'Inmediato',        syntax: arch==='ocuns'?'imm (lda)':'#n',      effect:'valor literal n',                  ex: arch==='addr1'?'ADD #5':arch==='ocuns'?'lda R1, 0x10':'ADD R1, R2, #5',          avail:'ok' },
    { name:'Por registro',     syntax:'Rn',      effect:'valor de Rn',                       ex: arch==='addr1'?'ADD R1':arch==='ocuns'?'add R3, R1, R2':'ADD R3, R1, R2',            avail:'ok' },
    { name:'Directo (var)',    syntax:'var/addr', effect:'MEM[var]',                          ex: arch==='addr1'?'LOAD a':'LOAD R1, a',                avail: arch==='ocuns'?'bad':'ok' },
    { name:'Indirecto (reg)',  syntax:'(Rn)',     effect:'MEM[Rn] — Rn contiene la dir.',    ex:'LOAD R2, (R1)',    avail: arch==='addr1'?'neu':arch==='ocuns'?'bad':'ok' },
    { name:'Desplazamiento',  syntax:'n(Rn)',    effect:'MEM[Rn + n]',                       ex: arch==='ocuns'?'load R2, 2(R1)':'LOAD R2, 2(R1)',   avail: ['risc','cisc','addr2','addr3','ocuns'].includes(arch)?'ok':'neu' },
  ];
  addrModes.forEach(m => {
    html += `<tr>
      <td><div style="font-family:var(--mono);font-size:11px;font-weight:700;color:var(--text)">${escHtml(m.name)}</div></td>
      <td><div style="font-family:var(--mono);font-size:11px;color:var(--yellow)">${escHtml(m.syntax)}</div></td>
      <td><div class="op-desc">${escHtml(m.effect)}</div></td>
      <td><div style="font-family:var(--mono);font-size:10px;color:var(--cyan)">${escHtml(m.ex)}</div></td>
      <td><span class="op-badge ${m.avail}">${m.avail==='ok'?'✓ disponible':m.avail==='bad'?'✗ no permitido':'~ limitado'}</span></td>
    </tr>`;
  });
  html += `</tbody></table>`;

  // ── ALIAS / EQUIVALENCES TABLE ──
  html += `<div class="ops-section-title" style="--arch-accent:#e3b341">Equivalencias y Alias de Instrucciones</div>`;
  html += `<table class="ops-table">
    <thead><tr>
      <th style="width:80px">Alias</th>
      <th style="width:100px">Canónico</th>
      <th>Descripción y uso</th>
    </tr></thead>
    <tbody>`;
  OP_ALIASES_TABLE.forEach(a => {
    html += `<tr>
      <td><span style="font-family:var(--mono);font-size:13px;font-weight:700;color:var(--yellow)">${escHtml(a.alias)}</span></td>
      <td><span style="font-family:var(--mono);font-size:12px;font-weight:700;color:var(--cyan)">${escHtml(a.canonical)}</span></td>
      <td><div class="op-desc">${escHtml(a.desc)}</div></td>
    </tr>`;
  });
  html += `</tbody></table>
  <div style="font-family:var(--mono);font-size:10px;color:var(--text3);margin:8px 0 20px;padding:8px 12px;background:rgba(227,179,65,0.05);border:1px solid rgba(227,179,65,0.2);border-radius:6px">
    💡 Todas las instrucciones se pueden escribir en <strong style="color:var(--yellow)">minúsculas o mayúsculas</strong> indistintamente: <code style="color:var(--cyan)">load</code> = <code style="color:var(--cyan)">LOAD</code>, <code style="color:var(--cyan)">mpy</code> = <code style="color:var(--cyan)">MPY</code> = <code style="color:var(--cyan)">MUL</code>
  </div>`;

  container.innerHTML = html;
}

// ══════════════════════════════════════════════════════════
// ARCHITECTURE GUIDE
// ══════════════════════════════════════════════════════════
const GUIDE_DATA = [
  {
    arch: 'risc',
    name: 'RISC — Reduced Instruction Set Computer',
    tagline: 'Load/Store puro · ALU solo registros · Instrucciones fijas',
    color: '#3fb950',
    intro: 'RISC es una filosofía de diseño donde cada instrucción es simple, de tamaño fijo, y ejecuta en exactamente 1 ciclo de clock. La clave: la ALU NUNCA toca memoria. Solo LOAD y STORE acceden a RAM.',
    rules: [
      { text: 'LOAD y STORE son las ÚNICAS instrucciones que acceden a memoria', key: true },
      { text: 'ADD/SUB/MUL/etc. solo operan sobre registros (Rn) o inmediatos (#n)', key: true },
      { text: 'Formato de 3 operandos: OP Rdest, Rsrc1, Rsrc2', key: false },
      { text: 'Todas las instrucciones tienen el mismo tamaño (ej: 32 bits en ARM/MIPS)', key: false },
      { text: 'Muchos registros de propósito general (R0-R7 en este simulador)', key: false },
    ],
    workflow: `; Para calcular c = a + b en RISC:
LOAD R1, a        ; 1. Traer a de memoria → R1
LOAD R2, b        ; 2. Traer b de memoria → R2  
ADD  R3, R1, R2   ; 3. Sumar en la ALU (solo registros)
STORE R3, c       ; 4. Guardar resultado en memoria

; ERROR TÍPICO (no permitido en RISC):
; ADD R3, a, b    ← ✗ ALU no puede leer memoria directamente`,
    pros: ['Pipeline eficiente (1 ciclo por instrucción)','Compiladores pueden optimizar mejor','Consumo de energía menor (ARM en móviles)','Más registros disponibles'],
    cons: ['Más instrucciones por operación compleja','El programador hace más trabajo','Mayor tráfico en el bus de instrucciones'],
    realWorld: 'ARM (celulares/tablets), MIPS (routers/consolas), RISC-V (procesadores open source modernos)',
  },
  {
    arch: 'cisc',
    name: 'CISC — Complex Instruction Set Computer',
    tagline: 'ALU con acceso a memoria · Instrucciones potentes · Tamaño variable',
    color: '#bc8cff',
    intro: 'CISC permite que la ALU opere directamente sobre memoria. Una sola instrucción puede leer, operar y escribir. El objetivo histórico era acercar el lenguaje de máquina a los lenguajes de alto nivel.',
    rules: [
      { text: 'La ALU puede usar operandos de memoria directamente en cualquier instrucción', key: true },
      { text: 'Un ADD puede sumar MEM[a] + MEM[b] sin LOADs previos', key: true },
      { text: 'Las instrucciones tienen tamaño variable (algunos bytes, algunas decenas)', key: false },
      { text: 'Hay muchos modos de direccionamiento complejos disponibles', key: false },
      { text: 'Internamente, CPUs modernas (x86) traducen CISC a micro-ops RISC', key: false },
    ],
    workflow: `; Para calcular c = a + b en CISC:
ADD  R1, a, b     ; 1 instrucción: R1 = MEM[a] + MEM[b]
STORE R1, c       ; Guardar resultado

; O incluso más directo:
LOAD R1, a        ; También se puede usar estilo RISC
ADD  R1, b        ; R1 = R1 + MEM[b]  (estilo 2 direcciones)
STORE R1, c`,
    pros: ['Menos instrucciones para tareas complejas','Código más compacto (menos bytes)','Más fácil programar en assembler','Compatible con software antiguo (x86)'],
    cons: ['Hardware más complejo (decodificador más grande)','Difícil de hacer pipeline eficiente','Instrucciones de distinto largo complican el fetch'],
    realWorld: 'x86/x64 (Intel/AMD), 8086, Motorola 68000. La PC que usás corre x86-64 (CISC).',
  },
  {
    arch: 'addr0',
    name: '0 Direcciones — Arquitectura de Pila',
    tagline: 'Sin operandos explícitos · PUSH/POP · Stack implícita',
    color: '#e06c75',
    intro: 'La arquitectura de 0 direcciones usa una PILA (stack) como estructura de datos implícita. Ninguna instrucción ALU tiene operandos: ADD simplemente toma los dos valores del tope de la pila (TOS y TOS-1), los suma, y empuja el resultado. Para mover datos a/de memoria se usan PUSH y POP.',
    rules: [
      { text: 'Las operaciones ALU no tienen operandos: operan sobre los dos primeros elementos de la pila', key: true },
      { text: 'PUSH var: empuja MEM[var] a la pila  |  POP var: saca TOS y lo guarda en MEM[var]', key: true },
      { text: 'Las instrucciones son muy cortas (solo el opcode, sin operandos)', key: false },
      { text: 'El orden de PUSH importa: PUSH a; PUSH b; SUB → TOS-1 - TOS = a - b', key: false },
      { text: 'DUP duplica el tope (clave en parciales para optimizar profundidad de pila sin recalcular subexpresiones)', key: false },
      { text: 'SWAP intercambia los dos primeros elementos', key: false },
    ],
    workflow: `; Para calcular c = a + b en 0-dir:
PUSH a            ; pila ← MEM[a]
PUSH b            ; pila ← MEM[b]
ADD               ; saca a y b, empuja (a+b)
POP  c            ; MEM[c] = TOS = a+b

; Para c = (a + b) * d:
PUSH a            ; pila: [a]
PUSH b            ; pila: [a, b]
ADD               ; pila: [a+b]
PUSH d            ; pila: [a+b, d]
MUL               ; pila: [(a+b)*d]
POP  c            ; MEM[c] = resultado`,
    pros: ['Instrucciones mínimas (sin operandos que codificar)','Hardware muy simple','Código compacto en bytes','Evaluación natural de expresiones RPN (Notación Polaca Inversa)'],
    cons: ['El orden de PUSH/POP es crítico y fácil de confundir','Difícil acceder a valores en medio de la pila sin DUP/SWAP','No hay registros de propósito general disponibles','Overhead de stack para operaciones simples'],
    realWorld: 'JVM (Java Virtual Machine), .NET CLR, PostScript (impresoras), HP calculadoras (RPN), arquitectura Intel x87 FPU',
  },
  {
    arch: 'addr1',
    name: '1 Dirección — Arquitectura Acumuladora',
    tagline: 'ACC implícito · 1 operando explícito · Código muy compacto',
    color: '#ffa657',
    intro: 'La arquitectura de 1 dirección usa un registro especial llamado Acumulador (ACC) que es implícito en todas las operaciones. Cada instrucción solo especifica 1 operando explícito; el otro siempre es ACC. Resultado siempre va a ACC.',
    rules: [
      { text: 'Hay un único registro especial: el Acumulador (ACC = R0 en este simulador)', key: true },
      { text: 'ADD var → ACC = ACC + MEM[var]  (ACC es siempre src1 y dst implícito)', key: true },
      { text: 'LOAD var → ACC = MEM[var]  (carga en acumulador)', key: true },
      { text: 'STORE var → MEM[var] = ACC  (guarda el acumulador)', key: true },
      { text: 'Solo se especifica 1 dirección en cada instrucción', key: false },
    ],
    workflow: `; Para calcular c = a + b en 1-dir:
LOAD a            ; ACC = MEM[a]  (carga a en ACC)
ADD  b            ; ACC = ACC + MEM[b]  (suma b)
STORE c           ; MEM[c] = ACC  (guarda resultado)

; Para calcular c = (a + b) * d:
LOAD a            ; ACC = a
ADD  b            ; ACC = a + b
MUL  d            ; ACC = (a+b) * d
STORE c           ; MEM[c] = resultado`,
    pros: ['Instrucciones muy cortas (solo 1 operando)','Hardware muy simple','Ideal para microcontroladores pequeños'],
    cons: ['ACC es un cuello de botella (no hay paralelismo)','Muchos accesos a memoria (cargar/guardar ACC constantemente)','Código largo para expresiones complejas'],
    realWorld: 'Calculadoras antiguas, Intel 8080, MOS 6502 (Apple II, NES, Commodore 64)',
  },
  {
    arch: 'addr1_5',
    name: '1.5 Direcciones — Registro Implícito',
    tagline: 'Destino explícito · src2 acumula · Intermedio entre 1 y 2 dir.',
    color: '#58a6ff',
    intro: 'Variante de la arquitectura de 1 dirección donde el destino es un registro explícito, pero las operaciones ALU son "destructivas": el destino también actúa como primer operando. Rd = Rd OP src.',
    rules: [
      { text: 'OP Rd, src → Rd = Rd OP src  (destino también es fuente)', key: true },
      { text: 'ADD R1, b → R1 = R1 + MEM[b]  (R1 se modifica)', key: true },
      { text: 'src puede ser registro, inmediato o memoria', key: false },
      { text: 'Necesitás un LOAD previo para tener el primer operando en Rd', key: false },
    ],
    workflow: `; Para calcular c = a + b en 1.5-dir:
LOAD R1, a        ; R1 = MEM[a]
ADD  R1, b        ; R1 = R1 + MEM[b]  ← destructivo
STORE R1, c       ; MEM[c] = R1

; Cuidado: ADD sobreescribe R1
; Para c = a + b + d:
LOAD R1, a        ; R1 = a
ADD  R1, b        ; R1 = a + b
ADD  R1, d        ; R1 = a + b + d
STORE R1, c`,
    pros: ['Más flexible que 1-dir puro','Código compacto para operaciones en cadena','Buen balance hardware/código'],
    cons: ['Operaciones destructivas: R1 se pierde','Hay que hacer LOAD antes de operar','Difícil paralelizar sin copiar registros'],
    realWorld: 'Variante del 8080/Z80, algunos DSPs de señal digital',
  },
  {
    arch: 'addr2',
    name: '2 Direcciones — Dos Operandos',
    tagline: 'Dos operandos explícitos · Destino destructivo · Estilo x86',
    color: '#e3b341',
    intro: 'La arquitectura de 2 direcciones es muy común en la historia (estilo x86 / ARM Thumb-1). Dos operandos explícitos, pero el destino también es fuente: ADD R1, R2 hace R1 = R1 + R2. El valor original de R1 se pierde.',
    rules: [
      { text: 'OP Rd, src2 → Rd = Rd OP src2  (Rd es destino Y primer fuente)', key: true },
      { text: 'ADD R1, R2 → R1 = R1 + R2  (R1 sobrescrito)', key: true },
      { text: 'src2 puede ser registro, inmediato, o memoria (depende de la implementación)', key: false },
      { text: 'Para no perder R1, hay que copiarlo antes con MOV R3, R1', key: false },
    ],
    workflow: `; Para calcular c = a + b en 2-dir:
LOAD R1, a        ; R1 = a
LOAD R2, b        ; R2 = b
ADD  R1, R2       ; R1 = R1 + R2 = a + b  (R1 sobrescrito)
STORE R1, c       ; MEM[c] = R1

; Para c = a + b  pero necesitamos a intacto:
LOAD R1, a        ; R1 = a
LOAD R2, b
MOV  R3, R1       ; R3 = copia de R1 (antes de destruirlo)
ADD  R1, R2       ; R1 = a + b
ADD  R3, R2       ; R3 = a + b (desde copia)`,
    pros: ['Balance entre complejidad y potencia','Compatible con estilo x86 clásico','Menos instrucciones que 1-dir'],
    cons: ['El primer operando siempre se pierde (hay que copiar si lo necesitamos)','Más complejo que 3-dir para expresiones con múltiples usos'],
    realWorld: 'Intel x86/x64 (ADD EAX, EBX), ARM Thumb, Z80, 8086',
  },
  {
    arch: 'ocuns',
    name: '0CUNS — ISA Educativa de 16 bits',
    tagline: '16 opcodes · 3 formatos · 16 registros · Load/Store con offset',
    color: '#22d3ee',
    intro: '0CUNS es una ISA educativa compacta de 16 bits diseñada para enseñar los conceptos fundamentales de arquitectura. Tiene exactamente 16 instrucciones (opcodes 0x0–0xF), 3 formatos de instrucción fija de 16 bits, y 16 registros de propósito general. Su arquitectura es tipo RISC: solo load y store acceden a memoria, con modo de direccionamiento base+offset.',
    rules: [
      { text: 'Instrucciones de 16 bits (4 dígitos hex) en memoria de 256 bytes (0x00–0xFF, 1 byte por celda en complemento a 2). PC de 8 bits (mod 256)', key: true },
      { text: 'Formato I: op(4)|d(4)|s(4)|t(4). Formato II: op(4)|d(4)|addr(8). Formato III: op(4)|d(4)|pad(8)', key: true },
      { text: '16 registros de 8 bits (R0–R9, RA–RF). RF (R15) está cableado a 0 (siempre vale 0, ignora escrituras)', key: true },
      { text: 'E/S mapeada en memoria en 0xFF: leer/escribir en 0xFF accede a entrada/salida estándar', key: true },
      { text: 'lda Rd, imm → carga constante de 8 bits (0x00–0xFF) en registro (Formato II)', key: false },
      { text: 'load Rd, off(Rs) → Rd = MEM[Rs + off]  |  store Rs, off(Rd) → MEM[Rd + off] = Rs', key: false },
      { text: 'jz/jg son saltos RELATIVOS (PC ← PC + offset). call Rd, addr es ABSOLUTO (Rd ← PC; PC ← addr); se retorna con jmp Rd', key: true },
      { text: 'Sin MUL/DIV: multiplicar por 2ⁿ con lsh y dividir por 2ⁿ con rsh', key: false },
    ],
    workflow: `; Para calcular c = a + b en 0CUNS:
lda   R1, 16         ; R1 = 0x10 (dirección base, Formato II)
load  R2, 0(R1)      ; R2 = MEM[R1+0] = a  (Formato I)
load  R3, 2(R1)      ; R3 = MEM[R1+2] = b  (Formato I)
add   R4, R2, R3     ; R4 = R2 + R3 = a+b  (Formato I)
store R4, 4(R1)      ; MEM[R1+4] = R4 → c  (Formato I)
hlt                  ; detener (Formato III)

; Para c = a AND b:
lda   R1, 16
load  R2, 0(R1)      ; a
load  R3, 2(R1)      ; b
and   R4, R2, R3     ; a & b bit a bit
store R4, 4(R1)
hlt`,
    pros: ['ISA ultra-simple: solo 16 instrucciones','3 formatos regulares: fácil de implementar en hardware','Instrucciones de tamaño fijo (16 bits)','Ideal para entender cómo se decodifica hardware real'],
    cons: ['Pocas instrucciones: no hay MUL, DIV, OR, NOR','Solo 8 bits de inmediato (lda carga máx 255)','No hay modo de pila nativo (hay que simularlo)'],
    realWorld: 'Arquitecturas educativas tipo LC-3 (Patt & Patel), RISC-V bare-metal, diseños de CPU en Verilog/VHDL universitarios',
  },
  {
    arch: 'addr3',
    name: '3 Direcciones — Tres Operandos',
    tagline: 'Destino independiente · Sin restricciones · Máxima flexibilidad',
    color: '#f78166',
    intro: 'La arquitectura de 3 direcciones tiene un operando destino independiente de los fuentes. ADD R3, a, b hace R3 = a + b sin tocar a ni b. Es similar a RISC pero sin la restricción Load/Store: los operandos pueden ser memoria directamente.',
    rules: [
      { text: 'OP Rd, src1, src2 → Rd = src1 OP src2  (Rd, src1, src2 son todos independientes)', key: true },
      { text: 'src1 y src2 pueden ser registros, inmediatos o memoria', key: true },
      { text: 'No hay restricción Load/Store como en RISC', key: false },
      { text: 'Instrucciones más largas (más bits para codificar 3 operandos)', key: false },
    ],
    workflow: `; Para calcular c = a + b en 3-dir:
ADD  R3, a, b     ; R3 = MEM[a] + MEM[b]  (1 instrucción!)
STORE R3, c       ; MEM[c] = R3

; Para c = (a + b) * d:
ADD  R1, a, b     ; R1 = a + b
MUL  R2, R1, d    ; R2 = R1 * MEM[d] = (a+b)*d
STORE R2, c

; Diferencia con RISC: podés usar variables directamente
; En RISC necesitarías 2 LOADs previos`,
    pros: ['Mínima cantidad de instrucciones','No se pierden operandos','Código muy legible y compacto','Ideal para optimización por compiladores'],
    cons: ['Instrucciones más largas (3 operandos = más bits)','Hardware más complejo (decodificador, más buses)','Menos común en hardware real'],
    realWorld: 'Algunas variantes de MIPS (pseudo-instrucciones), arquitecturas académicas, GPUs modernas (GLSL/HLSL internamente)',
  },
];

function renderGuide() {
  const container = document.getElementById('guide-content');
  if (!container) return;

  const groups = [
    { id: 'register', title: 'Operandos en registros', subtitle: 'RISC y CISC · cómo la CPU obtiene los datos' },
    { id: 'operand', title: 'Arquitecturas por operandos', subtitle: 'Pila, acumulador y formatos de 1, 1.5, 2 y 3 direcciones' },
    { id: 'educational', title: 'ISA educativa', subtitle: 'Una máquina pequeña para aprender el ciclo completo' },
  ];
  const categoryFor = arch => arch === 'risc' || arch === 'cisc' ? 'register' : arch === 'ocuns' ? 'educational' : 'operand';

  container.innerHTML = groups.map(group => {
    const items = GUIDE_DATA
      .filter(g => categoryFor(g.arch) === group.id)
      .sort((a, b) => a.arch === currentArch ? -1 : b.arch === currentArch ? 1 : 0);
    if (!items.length) return '';
    const cards = items.map(g => {
    const isActive = g.arch === currentArch;
    return `<div class="guide-card ${isActive ? 'open' : ''}" id="guide-card-${g.arch}">
      <div class="guide-card-header" onclick="toggleGuide('${g.arch}')">
        <div class="guide-arch-icon" style="background:${g.color}18;border:1px solid ${g.color}44;color:${g.color}">
          ${ARCH_DEFS[g.arch].name.split(' ')[0].substring(0,4).toUpperCase()}
        </div>
        <div>
          <div class="guide-arch-name" style="${isActive?`color:${g.color}`:''}">${g.name}</div>
          <div class="guide-arch-tagline">${g.tagline}</div>
        </div>
        ${isActive ? `<span style="font-family:var(--mono);font-size:9px;letter-spacing:1px;color:${g.color};background:${g.color}14;border:1px solid ${g.color}44;padding:2px 8px;border-radius:8px;margin-left:auto;margin-right:10px">ACTIVA</span>` : ''}
        <span class="guide-arrow">▶</span>
      </div>
      <div class="guide-body">
        <div class="guide-detail-grid">
        <div class="guide-section">
          <div class="guide-section-label">Concepto</div>
          <div style="font-size:12px;color:var(--text2);line-height:1.7;background:var(--bg3);padding:12px;border-radius:6px;border-left:3px solid ${g.color}">${escHtml(g.intro)}</div>
        </div>
        <div class="guide-section">
          <div class="guide-section-label">Reglas clave</div>
          <div class="guide-rule-list">
            ${g.rules.map(r=>`<div class="guide-rule ${r.key?'key':''}">${r.key?'⚡ ':'    '}${escHtml(r.text)}</div>`).join('')}
          </div>
        </div>
        <div class="guide-section">
          <div class="guide-section-label">Cómo escribir código — flujo típico</div>
          <div class="guide-code-block">${syntaxHighlight(g.workflow)}</div>
        </div>
        <div class="guide-section">
          <div class="guide-section-label">Ventajas y desventajas</div>
          <div class="guide-pro-con">
            <div class="guide-pros">
              <div class="guide-pc-title">Ventajas</div>
              ${g.pros.map(p=>`<div class="guide-pc-item">${escHtml(p)}</div>`).join('')}
            </div>
            <div class="guide-cons">
              <div class="guide-pc-title">Desventajas</div>
              ${g.cons.map(c=>`<div class="guide-pc-item">${escHtml(c)}</div>`).join('')}
            </div>
          </div>
        </div>
        <div class="guide-section">
          <div class="guide-section-label">Ejemplos del mundo real</div>
          <div style="font-family:var(--mono);font-size:11px;color:var(--text3);background:var(--bg3);border-radius:5px;padding:8px 12px">${escHtml(g.realWorld)}</div>
        </div>
        </div>
        <div style="margin-top:12px">
          <button class="btn btn-ghost btn-sm" onclick="setArch('${g.arch}');document.getElementById('arch-select').value='${g.arch}';switchTab('sandbox')" style="border-color:${g.color}44;color:${g.color}">
            ▶ Practicar en Sandbox con ${ARCH_DEFS[g.arch].name}
          </button>
        </div>
      </div>
    </div>`;
    }).join('');
    return `<section class="guide-group-section" data-guide-section="${group.id}">
      <header class="guide-group-heading"><div><h2>${group.title}</h2><p>${group.subtitle}</p></div><span>${items.length} ${items.length === 1 ? 'modelo' : 'modelos'}</span></header>
      <div class="guide-card-grid">${cards}</div>
    </section>`;
  }).join('');
  filterGuideCards();
}

let currentGuideFilter = 'all';
function filterGuideCards(group, button) {
  if (group) currentGuideFilter = group;
  if (button) {
    document.querySelectorAll('.guide-filter').forEach(item => item.classList.toggle('active', item === button));
  } else {
    document.querySelectorAll('.guide-filter').forEach(item => item.classList.toggle('active', item.dataset.guideFilter === currentGuideFilter));
  }
  const query = (document.getElementById('guide-search')?.value || '').trim().toLocaleLowerCase();
  let visibleCount = 0;
  document.querySelectorAll('.guide-card').forEach(card => {
    const groupMatch = currentGuideFilter === 'all' || card.closest('[data-guide-section]')?.dataset.guideSection === currentGuideFilter;
    const textMatch = !query || card.textContent.toLocaleLowerCase().includes(query);
    const visible = groupMatch && textMatch;
    card.hidden = !visible;
    if (visible) visibleCount++;
  });
  document.querySelectorAll('.guide-group-section').forEach(section => {
    section.hidden = !section.querySelector('.guide-card:not([hidden])');
  });
  const empty = document.getElementById('guide-empty-state');
  if (empty) empty.hidden = visibleCount > 0;
}

function toggleGuide(arch) {
  const card = document.getElementById(`guide-card-${arch}`);
  if (card) card.classList.toggle('open');
}

function syntaxHighlight(code) {
  return escHtml(code)
    .replace(/;.*$/gm, m => `<span class="c">${m}</span>`)
    .replace(/\b(LOAD|STORE|ADD|SUB|MUL|DIV|AND|OR|XOR|SHL|SHR|MOV|PUSH|POP|DUP|SWAP)\b/g, m => `<span class="op">${m}</span>`)
    .replace(/\b(lda|load|store|add|sub|and|xor|lsh|rsh|inc|dec|jz|jg|jmp|call|hlt)\b/g, m => `<span class="op">${m}</span>`)
    .replace(/\b(R[0-9]{1,2})\b/g, m => `<span class="r">${m}</span>`)
    .replace(/\b(ACC)\b/g, m => `<span class="r">${m}</span>`)
    .replace(/\b(a|b|c|d)\b(?!\s*=)/g, m => `<span class="v">${m}</span>`)
    .replace(/#\d+/g, m => `<span class="imm">${m}</span>`)
    .replace(/(-?\d+)\(R\d+\)/g, m => `<span class="imm">${m}</span>`);
}


// ══════════════════════════════════════════════════════════
// VARIABLE MANAGEMENT
// ══════════════════════════════════════════════════════════
const RESERVED_NAMES = new Set(['R0','R1','R2','R3','R4','R5','R6','R7','ACC','PC','SP']);
const VAR_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(l=>!['e','f','g','h'].includes(l)); // avoid ambiguity

function addVariable() {
  // Find next unused single letter
  let name = null;
  for (const l of VAR_LETTERS) {
    if (!vars[l]) { name = l; break; }
  }
  if (!name) {
    // Try two-letter names
    for (let i=0; i<26; i++) {
      const n = 'v' + String.fromCharCode(97+i);
      if (!vars[n]) { name = n; break; }
    }
  }
  if (!name || Object.keys(vars).length >= 12) {
    alert('Máximo 12 variables.'); return;
  }
  // Assign next available memory slot
  const usedSlots = new Set(Object.values(vars).map(a=>(a-MEM_BASE)/2));
  let slot = 0;
  while (usedSlots.has(slot)) slot++;
  if (slot > 11) { alert('Sin espacio en memoria.'); return; }
  vars[name] = MEM_BASE + slot*2;
  varNames.push(name);
  // Random initial value
  const val = Math.floor(Math.random()*20)+1;
  writeMem(vars[name], val);
  renderVarBindings();
  renderMemGrid();
}

function removeVariable(name) {
  if (['a','b','c','d'].includes(name)) { alert('Las variables a, b, c, d son fijas.'); return; }
  delete vars[name];
  varNames = varNames.filter(n=>n!==name);
  renderVarBindings();
  renderMemGrid();
}

function renderVarBindings() {
  const list = document.getElementById('var-list');
  if (!list) return;
  list.innerHTML = varNames.map(name => {
    const addr = vars[name];
    if (addr === undefined) return '';
    const val = readMem(addr);
    const col = varColor(name);
    const canRemove = !['a','b','c','d'].includes(name);
    return `<div class="var-row" style="margin-bottom:5px">
      <span class="var-label" style="color:${col}">${name}</span>
      <span class="var-eq">=</span>
      <span class="var-addr-box" style="border-color:${col}44;color:${col}" title="0x${addr.toString(16).toUpperCase()}">0x${addr.toString(16).toUpperCase()}</span>
      <span class="var-arrow">→</span>
      <span class="var-val-box" style="color:${col}">${typeof fmtVal === 'function' ? fmtVal(val) : val}</span>
      ${canRemove ? `<button onclick="removeVariable('${name}')" style="background:none;border:none;color:var(--text3);cursor:pointer;font-size:11px;padding:0 2px" title="Eliminar variable">✕</button>` : ''}
    </div>`;
  }).join('');
}

// ══════════════════════════════════════════════════════════
// STACK DISPLAY (for addr0)
// ══════════════════════════════════════════════════════════
function renderStackIndicator() {
  const def = ARCH_DEFS[currentArch];
  if (!def.stackBased) return;
  // Show stack state in output
}

// ══════════════════════════════════════════════════════════
// 0CUNS INSTRUCTION SET TABLE
// ══════════════════════════════════════════════════════════
const OCUNS_INSTRUCTIONS = [
  { opcode:'0', hex:'0', mnemonic:'add',   desc:'Suma',                format:'I',  pseudo:'R[d] ← R[s] + R[t]',           color:'#3fb950' },
  { opcode:'1', hex:'1', mnemonic:'sub',   desc:'Resta',               format:'I',  pseudo:'R[d] ← R[s] - R[t]',           color:'#3fb950' },
  { opcode:'2', hex:'2', mnemonic:'and',   desc:'AND lógico',          format:'I',  pseudo:'R[d] ← R[s] & R[t]',           color:'#58a6ff' },
  { opcode:'3', hex:'3', mnemonic:'xor',   desc:'XOR lógico',          format:'I',  pseudo:'R[d] ← R[s] ^ R[t]',           color:'#58a6ff' },
  { opcode:'4', hex:'4', mnemonic:'lsh',   desc:'Shift izquierda',     format:'I',  pseudo:'R[d] ← R[s] << R[t]',          color:'#e3b341' },
  { opcode:'5', hex:'5', mnemonic:'rsh',   desc:'Shift derecha',       format:'I',  pseudo:'R[d] ← R[s] >> R[t]',          color:'#e3b341' },
  { opcode:'6', hex:'6', mnemonic:'load',  desc:'Carga de memoria',    format:'I',  pseudo:'R[d] ← mem[offset + R[s]]',    color:'#ffa657' },
  { opcode:'7', hex:'7', mnemonic:'store', desc:'Escritura en memoria',format:'I',  pseudo:'mem[offset + R[d]] ← R[s]',    color:'#ffa657' },
  { opcode:'8', hex:'8', mnemonic:'lda',   desc:'Carga de dirección',  format:'II', pseudo:'R[d] ← addr',                  color:'#bc8cff' },
  { opcode:'9', hex:'9', mnemonic:'jz',    desc:'Salto si cero',       format:'II', pseudo:'if (R[d] == 0) PC ← PC + addr',color:'#f78166' },
  { opcode:'A', hex:'A', mnemonic:'jg',    desc:'Salto si mayor',      format:'II', pseudo:'if (R[d] > 0) PC ← PC + addr', color:'#f78166' },
  { opcode:'B', hex:'B', mnemonic:'call',  desc:'Salto y enlace',      format:'II', pseudo:'R[d] ← PC; PC ← addr',         color:'#f78166' },
  { opcode:'C', hex:'C', mnemonic:'jmp',   desc:'Salto por registro',  format:'III',pseudo:'PC ← R[d]',                    color:'#ff79c6' },
  { opcode:'D', hex:'D', mnemonic:'inc',   desc:'Incremento',          format:'III',pseudo:'R[d] ← R[d] + 1',              color:'#50fa7b' },
  { opcode:'E', hex:'E', mnemonic:'dec',   desc:'Decremento',          format:'III',pseudo:'R[d] ← R[d] - 1',              color:'#50fa7b' },
  { opcode:'F', hex:'F', mnemonic:'hlt',   desc:'Detener CPU',         format:'III',pseudo:'exit',                         color:'#e06c75' },
];

const OCUNS_FORMATS = {
  I:   { name:'Formato I',   fields:'opcode(4) | d(4) | s(4) | t(4)',   desc:'4 campos de 4 bits. opcode, registro destino d, fuente s, fuente t. Para ops registro-registro y load/store con offset.' },
  II:  { name:'Formato II',  fields:'opcode(4) | d(4) | addr(8)',        desc:'3 campos. opcode, registro d, dirección de 8 bits. Para instrucciones que usan una dirección de memoria o saltos.' },
  III: { name:'Formato III', fields:'opcode(4) | d(4) | padding(8)',     desc:'Solo opcode y registro d. Sin operandos de memoria ni fuentes adicionales. Para inc, dec, jmp, hlt.' },
};

function renderOCUNSTable() {
  const el = document.getElementById('addrmodes-content');
  if (!el) return;

  const fmtColors = { I:'#3fb950', II:'#58a6ff', III:'#e3b341' };

  let html = `
  <!-- 0CUNS Hero Card -->
  <div style="background:linear-gradient(135deg,rgba(34,211,238,0.08) 0%,rgba(34,211,238,0.02) 100%);border:1px solid rgba(34,211,238,0.3);border-radius:12px;padding:20px 24px;margin-bottom:24px">
    <div style="display:flex;align-items:center;gap:16px;margin-bottom:12px">
      <div style="width:48px;height:48px;background:rgba(34,211,238,0.15);border:2px solid rgba(34,211,238,0.4);border-radius:10px;display:flex;align-items:center;justify-content:center;font-family:var(--mono);font-size:14px;font-weight:700;color:#22d3ee">0C</div>
      <div>
        <div style="font-size:18px;font-weight:800;color:#22d3ee;font-family:var(--mono)">0CUNS</div>
        <div style="font-size:11px;color:var(--text3);font-family:var(--mono)">Organización de Computadoras — UNS (ISA educativa de 16 bits)</div>
      </div>
      <div style="margin-left:auto;display:flex;gap:8px">
        <span style="font-family:var(--mono);font-size:10px;font-weight:700;padding:4px 10px;border-radius:8px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.3);color:#22d3ee">16-bit ISA</span>
        <span style="font-family:var(--mono);font-size:10px;font-weight:700;padding:4px 10px;border-radius:8px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.3);color:#22d3ee">16 opcodes</span>
        <span style="font-family:var(--mono);font-size:10px;font-weight:700;padding:4px 10px;border-radius:8px;background:rgba(34,211,238,0.12);border:1px solid rgba(34,211,238,0.3);color:#22d3ee">3 formatos</span>
      </div>
    </div>
    <div style="font-size:12px;color:var(--text2);line-height:1.7;border-left:3px solid #22d3ee;padding-left:12px">
      ISA educativa de 16 bits diseñada para enseñar los fundamentos de arquitectura de computadoras. Cada instrucción ocupa exactamente 16 bits.
      Solo <strong style="color:#22d3ee">load</strong> y <strong style="color:#22d3ee">store</strong> acceden a memoria usando modo <strong style="color:#22d3ee">base + offset</strong>.
      Las operaciones ALU toman <strong style="color:#22d3ee">3 registros</strong> (Formato I), y hay instrucciones de <strong style="color:#22d3ee">salto condicional</strong> (jz/jg).
    </div>
    <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
      <button onclick="document.getElementById('arch-select').value='ocuns';setArch('ocuns');switchTab('sandbox')" style="font-family:var(--mono);font-size:10px;font-weight:700;padding:6px 14px;border-radius:6px;border:1px solid rgba(34,211,238,0.4);background:rgba(34,211,238,0.1);color:#22d3ee;cursor:pointer">▶ Practicar en Sandbox</button>
      <button onclick="document.getElementById('arch-select').value='ocuns';setArch('ocuns');loadExample();switchTab('sandbox')" style="font-family:var(--mono);font-size:10px;font-weight:700;padding:6px 14px;border-radius:6px;border:1px solid rgba(34,211,238,0.25);background:rgba(34,211,238,0.05);color:var(--text3);cursor:pointer">📋 Cargar ejemplo</button>
    </div>
  </div>

  <div style="margin-bottom:20px">
    <div style="font-family:var(--mono);font-size:9px;letter-spacing:2.5px;text-transform:uppercase;color:var(--text3);margin-bottom:4px;display:flex;align-items:center;gap:10px">
      Formatos de instrucción
      <span style="flex:1;height:1px;background:var(--border)"></span>
    </div>
  </div>

  <!-- Formato cards -->
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:24px">`;

  Object.entries(OCUNS_FORMATS).forEach(([k,f]) => {
    html += `<div style="background:var(--bg2);border:1px solid ${fmtColors[k]}33;border-radius:8px;padding:12px">
      <div style="font-family:var(--mono);font-size:11px;font-weight:700;color:${fmtColors[k]};margin-bottom:6px">${f.name}</div>
      <div style="font-family:var(--mono);font-size:10px;background:var(--bg);border:1px solid var(--border);border-radius:4px;padding:6px 8px;color:var(--yellow);margin-bottom:6px">${escHtml(f.fields)}</div>
      <div style="font-size:11px;color:var(--text3);line-height:1.5">${escHtml(f.desc)}</div>
    </div>`;
  });
  html += `</div>`;

  // 0CUNS Key Exam Specs
  html += `
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:24px">
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#22d3ee;font-weight:700;margin-bottom:3px">MEMORIA Y PC</div>
      <div style="font-size:11px;color:var(--text2)">256 bytes (<code>0x00–0xFF</code>), 1 byte c/u (C2). PC de 8 bits (envuelve mod 256).</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#3fb950;font-weight:700;margin-bottom:3px">REGISTRO RF (R15)</div>
      <div style="font-size:11px;color:var(--text2)">Cableado a <strong>0</strong>: siempre lee <code>0</code> y descarta escrituras.</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#ffa657;font-weight:700;margin-bottom:3px">E/S EN 0xFF</div>
      <div style="font-size:11px;color:var(--text2)">Memory-mapped I/O: leer/escribir <code>0xFF</code> usa entrada/salida estándar.</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#f78166;font-weight:700;margin-bottom:3px">SALTOS Y SUBRUTINAS</div>
      <div style="font-size:11px;color:var(--text2)"><code>jz/jg</code> son relativos (<code>PC+off</code>); <code>call</code> es absoluto y vuelve con <code>jmp Rd</code>.</div>
    </div>
  </div>`;

  // Instruction table
  html += `
  <div style="font-family:var(--mono);font-size:9px;letter-spacing:2.5px;text-transform:uppercase;color:var(--text3);margin-bottom:10px;display:flex;align-items:center;gap:10px">
    Tabla de Instrucciones
    <span style="flex:1;height:1px;background:var(--border)"></span>
  </div>
  <table class="ops-table" style="margin-bottom:28px">
    <thead><tr>
      <th style="width:60px">Opcode</th>
      <th style="width:80px">Mnemónico</th>
      <th>Descripción</th>
      <th style="width:70px">Formato</th>
      <th>Pseudocódigo</th>
    </tr></thead>
    <tbody>`;

  OCUNS_INSTRUCTIONS.forEach(ins => {
    html += `<tr>
      <td><span style="font-family:var(--mono);font-size:14px;font-weight:700;color:${ins.color};background:${ins.color}18;border:1px solid ${ins.color}44;border-radius:4px;padding:2px 8px">${ins.opcode}</span></td>
      <td><span class="op-mnemonic" style="color:${ins.color}">${ins.mnemonic}</span></td>
      <td><span class="op-desc">${escHtml(ins.desc)}</span></td>
      <td><span style="font-family:var(--mono);font-size:10px;color:${fmtColors[ins.format]};background:${fmtColors[ins.format]}18;border:1px solid ${fmtColors[ins.format]}44;border-radius:4px;padding:2px 8px">${ins.format}</span></td>
      <td><span style="font-family:var(--mono);font-size:11px;color:var(--yellow)">${escHtml(ins.pseudo)}</span></td>
    </tr>`;
  });
  html += `</tbody></table>`;

  // Addressing modes table — all 11 from image
  html += `
  <div style="font-family:var(--mono);font-size:9px;letter-spacing:2.5px;text-transform:uppercase;color:var(--text3);margin-bottom:10px;display:flex;align-items:center;gap:10px">
    Modos de Direccionamiento
    <span style="flex:1;height:1px;background:var(--border)"></span>
  </div>`;

  const ADDR_MODES_FULL = [
    { name:'Registro',          mnemonic:'Ri',          op:'Ri',              example:'ADD R1, R2, R3',      desc:'El operando es el valor del registro Ri directamente. El más rápido — no accede a memoria.' },
    { name:'Registro Indirecto',mnemonic:'(Ri)',         op:'M[Ri]',           example:'LOAD R2, (R1)',       desc:'El registro Ri contiene la DIRECCIÓN de memoria donde está el operando. 1 acceso a memoria: lee la dirección desde el registro interno Ri y luego accede a M[Ri].' },
    { name:'Absoluto',          mnemonic:'addr',         op:'M[addr]',         example:'LOAD R1, 0x20',       desc:'La instrucción contiene la dirección exacta de memoria donde está el dato. Directo pero rígido (no dinámico).' },
    { name:'Absoluto Indirecto',mnemonic:'(addr)',        op:'M[M[addr]]',      example:'LOAD R1, (0x20)',     desc:'La instrucción tiene una dirección, en esa dirección hay OTRA dirección donde está el dato real. Doble indirección.' },
    { name:'Inmediato',         mnemonic:'#const',       op:'const',           example:'MOV R1, #42',         desc:'El operando es una CONSTANTE literal dentro de la instrucción. No accede a memoria. Ej: cargar el número 5 directamente.' },
    { name:'Auto-incremento',   mnemonic:'(Ri)+',        op:'M[Ri]; Ri++',     example:'LOAD R2, (R1)+',      desc:'Lee de M[Ri] y DESPUÉS incrementa Ri. Útil para recorrer arrays secuencialmente sin instrucción INC extra.' },
    { name:'Auto-decremento',   mnemonic:'-(Ri)',         op:'--Ri; M[Ri]',     example:'STORE R2, -(R1)',     desc:'PRIMERO decrementa Ri, luego accede a M[Ri]. Estilo PUSH de pila: SP apunta al siguiente libre, se decrementa antes de escribir.' },
    { name:'PC Relativo',       mnemonic:'PC(const)',    op:'M[PC + const]',   example:'JZ PC(+4)',           desc:'La dirección es el PC actual más una constante. Usado en saltos condicionales/incondicionales. El código es reubicable (position-independent).' },
    { name:'Base',              mnemonic:'Ri(addr)',     op:'M[Ri + addr]',    example:'LOAD R2, R1(8)',      desc:'El registro Ri actúa como base, addr es el desplazamiento. Ideal para acceder a campos de estructuras/registros.' },
    { name:'Indexado',          mnemonic:'addr(Ri)',     op:'M[addr + Ri]',    example:'LOAD R2, 0x100(R3)', desc:'La dirección base es fija (addr), el registro es el índice variable. Clásico para arrays: dirección_base + índice.' },
    { name:'Base Indexado',     mnemonic:'Ri(Rj)',       op:'M[Ri + Rj]',      example:'LOAD R3, R1(R2)',    desc:'Dos registros: uno como base, otro como índice. Ambos dinámicos. Máxima flexibilidad para matrices 2D o structs con índice variable.' },
    { name:'Pre-indexado Ind.', mnemonic:'@addr(Ri)',    op:'M[M[addr + Ri]]', example:'MOV R3, @0x300(R1)', desc:'Primero suma addr + Ri para obtener la dirección del puntero, luego desreferencia esa dirección para acceder al dato real (2 accesos a memoria). Muy tomado en parciales.' },
  ];

  html += `<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:24px">`;

  ADDR_MODES_FULL.forEach((m, i) => {
    const colors = ['#3fb950','#58a6ff','#ffa657','#bc8cff','#e3b341','#f78166','#56d4dd','#ff79c6','#50fa7b','#8be9fd','#e06c75'];
    const c = colors[i % colors.length];
    html += `<div style="background:var(--bg2);border:1px solid var(--border);border-left:3px solid ${c};border-radius:8px;padding:14px 16px;display:grid;grid-template-columns:160px 100px 160px 1fr;gap:12px;align-items:start">
      <div>
        <div style="font-size:12px;font-weight:700;color:${c};margin-bottom:2px">${escHtml(m.name)}</div>
        <div style="font-family:var(--mono);font-size:9px;letter-spacing:1px;text-transform:uppercase;color:var(--text3)">${i+1} de ${ADDR_MODES_FULL.length}</div>
      </div>
      <div>
        <div style="font-family:var(--mono);font-size:9px;color:var(--text3);margin-bottom:2px">Sintaxis</div>
        <div style="font-family:var(--mono);font-size:13px;font-weight:700;color:var(--yellow)">${escHtml(m.mnemonic)}</div>
      </div>
      <div>
        <div style="font-family:var(--mono);font-size:9px;color:var(--text3);margin-bottom:2px">Op. Accedido</div>
        <div style="font-family:var(--mono);font-size:12px;color:var(--cyan)">${escHtml(m.op)}</div>
        <div style="font-family:var(--mono);font-size:10px;color:var(--text3);margin-top:4px">${escHtml(m.example)}</div>
      </div>
      <div style="font-size:11px;color:var(--text2);line-height:1.6">${escHtml(m.desc)}</div>
    </div>`;
  });
  html += `</div>`;

  // 0CUNS Key Exam Specs
  html += `
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:24px">
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#22d3ee;font-weight:700;margin-bottom:3px">MEMORIA Y PC</div>
      <div style="font-size:11px;color:var(--text2)">256 bytes (<code>0x00–0xFF</code>), 1 byte c/u (C2). PC de 8 bits (envuelve mod 256).</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#3fb950;font-weight:700;margin-bottom:3px">REGISTRO RF (R15)</div>
      <div style="font-size:11px;color:var(--text2)">Cableado a <strong>0</strong>: siempre lee <code>0</code> y descarta escrituras.</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#ffa657;font-weight:700;margin-bottom:3px">E/S EN 0xFF</div>
      <div style="font-size:11px;color:var(--text2)">Memory-mapped I/O: leer/escribir <code>0xFF</code> usa entrada/salida estándar.</div>
    </div>
    <div style="background:var(--bg2);border:1px solid var(--border);border-radius:6px;padding:10px 12px">
      <div style="font-family:var(--mono);font-size:9px;color:#f78166;font-weight:700;margin-bottom:3px">SALTOS Y SUBRUTINAS</div>
      <div style="font-size:11px;color:var(--text2)"><code>jz/jg</code> son relativos (<code>PC+off</code>); <code>call</code> es absoluto y vuelve con <code>jmp Rd</code>.</div>
    </div>
  </div>`;

  // Visual summary legend
  html += `
  <div style="font-family:var(--mono);font-size:9px;letter-spacing:2.5px;text-transform:uppercase;color:var(--text3);margin-bottom:10px;display:flex;align-items:center;gap:10px">
    Resumen Visual: ¿Cuántas veces se accede a memoria?
    <span style="flex:1;height:1px;background:var(--border)"></span>
  </div>
  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:20px">
    <div style="background:rgba(63,185,80,0.07);border:1px solid rgba(63,185,80,0.25);border-radius:8px;padding:12px">
      <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--green);margin-bottom:6px">0 accesos a MEM</div>
      <div style="font-size:11px;color:var(--text2)">Registro (Ri), Inmediato (#const)</div>
      <div style="font-size:10px;color:var(--text3);margin-top:4px">Los datos están en registros o en la instrucción misma</div>
    </div>
    <div style="background:rgba(88,166,255,0.07);border:1px solid rgba(88,166,255,0.25);border-radius:8px;padding:12px">
      <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--cyan);margin-bottom:6px">1 acceso a MEM</div>
      <div style="font-size:11px;color:var(--text2)">Absoluto, Base, Indexado, Base Indexado, Auto-inc, Auto-dec, PC Relativo, Reg. Indirecto</div>
    </div>
    <div style="background:rgba(255,166,87,0.07);border:1px solid rgba(255,166,87,0.25);border-radius:8px;padding:12px">
      <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:var(--orange);margin-bottom:6px">2 accesos a MEM</div>
      <div style="font-size:11px;color:var(--text2)">Absoluto Indirecto, Pre-indexado Indirecto</div>
      <div style="font-size:10px;color:var(--text3);margin-top:4px">Lee la dirección (puntero), luego lee/escribe el dato</div>
    </div>
  </div>`;

  // ── [] Bracket conventions ──
  html += `
  <div style="font-family:var(--mono);font-size:9px;letter-spacing:2.5px;text-transform:uppercase;color:var(--text3);margin-bottom:10px;margin-top:8px;display:flex;align-items:center;gap:10px">
    Convención de Corchetes [ ]
    <span style="flex:1;height:1px;background:var(--border)"></span>
  </div>
  <div style="background:var(--bg2);border:1px solid rgba(34,211,238,0.25);border-radius:10px;padding:20px 24px;margin-bottom:24px">
    <div style="font-size:12px;color:var(--text2);line-height:1.8;margin-bottom:14px">
      En arquitectura de computadoras, los corchetes <span style="font-family:var(--mono);color:#22d3ee">[ ]</span> se usan para indicar <strong style="color:var(--text)">acceso a memoria</strong> (desreferencia).
      <br>La notación <span style="font-family:var(--mono);color:#22d3ee">M[X]</span> o <span style="font-family:var(--mono);color:#22d3ee">MEM[X]</span> significa: <em>"leer/escribir en la celda de memoria cuya dirección es X"</em>.
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
      <div style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:14px">
        <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:#3fb950;margin-bottom:10px">Notaciones equivalentes</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${[
            ['M[R1]',       'Contenido de memoria en dirección R1'],
            ['MEM[R1]',     'Igual que M[R1] — notación larga'],
            ['(R1)',        'En ensamblador: modo indirecto por R1'],
            ['*R1',         'En C/C++: dereferenciar puntero R1'],
            ['[R1]',        'En x86/ARM: modo de memoria indirecto'],
            ['R1^',         'En Pascal/Ada: dereferenciar puntero R1'],
          ].map(([syn, desc]) => `<div style="display:flex;gap:10px;align-items:baseline">
            <span style="font-family:var(--mono);font-size:12px;font-weight:700;color:#22d3ee;min-width:90px">${syn}</span>
            <span style="font-size:11px;color:var(--text3)">${desc}</span>
          </div>`).join('')}
        </div>
      </div>
      <div style="background:var(--bg3);border:1px solid var(--border);border-radius:8px;padding:14px">
        <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:#ffa657;margin-bottom:10px">Ejemplos prácticos</div>
        <div style="display:flex;flex-direction:column;gap:7px">
          ${[
            ['LOAD R2, (R1)',   'R2 ← M[R1]',          'Indirecto por registro'],
            ['LOAD R2, 4(R1)', 'R2 ← M[R1+4]',         'Base + desplazamiento'],
            ['LOAD R2, (R1)+', 'R2 ← M[R1]; R1++',     'Auto-incremento'],
            ['LOAD R2, -(R1)', 'R1--; R2 ← M[R1]',     'Auto-decremento'],
            ['LOAD R3, R1(R2)','R3 ← M[R1+R2]',        'Base-indexado'],
            ['LOAD R3, 0x10(R2)','R3 ← M[0x10+R2]',    'Indexado (base fija)'],
          ].map(([code, pseudo, name]) => `<div style="font-family:var(--mono);font-size:10px">
            <span style="color:var(--yellow)">${code}</span>
            <span style="color:var(--text3);margin:0 6px">→</span>
            <span style="color:#22d3ee">${pseudo}</span>
            <span style="color:var(--text3);font-size:9px;margin-left:6px">(${name})</span>
          </div>`).join('')}
        </div>
      </div>
    </div>
    <div style="background:rgba(255,166,87,0.06);border:1px solid rgba(255,166,87,0.2);border-radius:6px;padding:10px 14px">
      <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:#ffa657;margin-bottom:6px">⚠ Distinción crítica: Registro vs Memoria</div>
      <div style="display:flex;gap:20px;flex-wrap:wrap">
        <div style="font-size:11px;color:var(--text2)"><span style="font-family:var(--mono);color:#3fb950">R1</span> &nbsp;→ el <strong>valor</strong> almacenado en el registro R1</div>
        <div style="font-size:11px;color:var(--text2)"><span style="font-family:var(--mono);color:#22d3ee">M[R1]</span> → el <strong>valor en memoria</strong> cuya dirección está en R1</div>
        <div style="font-size:11px;color:var(--text2)"><span style="font-family:var(--mono);color:#bc8cff">M[M[R1]]</span> → doble indirección: R1 apunta a un puntero que apunta al dato</div>
      </div>
    </div>
    <div style="margin-top:12px;background:rgba(88,166,255,0.06);border:1px solid rgba(88,166,255,0.2);border-radius:6px;padding:10px 14px">
      <div style="font-family:var(--mono);font-size:10px;font-weight:700;color:#58a6ff;margin-bottom:6px">📝 Tips de Parcial — Trazas y Conteo de Accesos</div>
      <div style="font-size:11px;color:var(--text2);line-height:1.7">
        • <strong>Convención <code>MOV dest, src</code>:</strong> el primer operando es el destino y el segundo la fuente.<br>
        • <strong><code>xxxx(R)</code> vs <code>@xxxx(R)</code>:</strong> <code>0300(R1)</code> accede a <code>M[0300 + R1]</code> (1 acceso); <code>@0300(R1)</code> accede a <code>M[M[0300 + R1]]</code> (2 accesos).<br>
        • <strong>Conteo de accesos a memoria de datos:</strong> registros e inmediatos = 0; directo, reg. indirecto, indexado/base = 1; doble indirección = 2.
      </div>
    </div>
  </div>`;

  el.innerHTML = html;
}

// ══════════════════════════════════════════════════════════
// END NEW SECTIONS
// ══════════════════════════════════════════════════════════

function switchOut(name) {
  currentOutTab = name;
  ['exec','explain','math'].forEach(t => {
    document.getElementById(`output-${t}`).style.display = t===name?'block':'none';
  });
  document.querySelectorAll('.out-tab').forEach(b => {
    b.classList.toggle('active', b.textContent.toLowerCase().includes(
      name==='exec'?'ejecuc':name==='explain'?'expli':'matem'
    ));
  });
}

// ══════════════════════════════════════════════════════════
// HELPERS
// ══════════════════════════════════════════════════════════
function outLine(prefix, msg) {
  return `<div class="output-line"><span class="prefix">${prefix}</span><span class="msg">${msg}</span></div>`;
}
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

function buildRefChips() {
  const chipSets = {
    risc:    ['LOAD R1,a','LD R1,a','LDA R1,#5','LOAD R2,(R1)','STORE R1,c','ST R1,c','MOV R1,#n','ADD R3,R1,R2','SUB R3,R1,R2','MUL R3,R1,R2','MPY R3,R1,R2','AND R3,R1,R2','OR R3,R1,R2','XOR R3,R1,R2','SHL R2,R1,#1','SHR R2,R1,#1'],
    cisc:    ['LOAD R1,a','LD R1,a','STORE R1,c','ST R1,c','ADD R1,a,b','SUB R1,a,b','MUL R1,R1,b','MPY R1,R1,b','MOV R1,#n','AND R1,a,b','SHL R1,R1,#1'],
    addr0:   ['PUSH a','PUSH b','ADD','SUB','MUL','MPY','AND','OR','XOR','POP c','DUP','SWAP'],
    addr1:   ['LOAD a','LD a','LDA #5','STORE c','ST c','ADD b','SUB b','MUL b','MPY b','DIV b','AND b','OR b','XOR b','SHL #1','SHR #1','MOV #n'],
    addr1_5: ['LOAD R1,a','LD R1,a','STORE R1,c','ST R1,c','ADD R1,b','SUB R1,b','MUL R1,b','MPY R1,b','AND R1,b','OR R1,b','SHL R1,#1','SHR R1,#1'],
    addr2:   ['LOAD R1,a','LD R1,a','LOAD R2,b','STORE R1,c','ST R1,c','ADD R1,R2','SUB R1,R2','MUL R1,R2','MPY R1,R2','AND R1,R2','MOV R1,#n','SHL R1,#1'],
    addr3:   ['ADD R3,a,b','SUB R3,a,b','MUL R3,R1,b','MPY R3,R1,b','LOAD R1,a','LD R1,a','STORE R3,c','ST R3,c','AND R3,a,b','SHL R3,R1,#1'],
    ocuns: [
  'lda R1,100',
  'load R2,0(R1)',
  'store R2,4(R1)',

  'add R3,R1,R2',
  'sub R3,R1,R2',
  'and R3,R1,R2',
  'xor R3,R1,R2',

  'lsh R3,R1,R2',
  'rsh R3,R1,R2',

  'inc R1',
  'dec R1',

  'jz R1,8',
  'jg R1,8',

  'call R7,32',
  'jmp R7',

  'hlt'
],
  };
  const chips = chipSets[currentArch] || chipSets.risc;
  document.getElementById('ref-chips').innerHTML = chips.map(c =>
    `<span class="ref-chip" onclick="insertChip('${c}')">${c}</span>`
  ).join('');
}
function insertChip(text) {
  const ed = document.getElementById('code-editor');
  const sel = ed.selectionStart;
  const val = ed.value;
  ed.value = val.slice(0,sel) + text + val.slice(sel);
  ed.selectionStart = ed.selectionEnd = sel + text.length;
  ed.focus();
  updateLineNums();
}

// Line numbers sync
document.addEventListener('DOMContentLoaded', () => {
  const ed = document.getElementById('code-editor');
  ed.addEventListener('input', updateLineNums);
  ed.addEventListener('scroll', () => {
    document.getElementById('line-nums').scrollTop = ed.scrollTop;
  });
  updateLineNums();
});

// ══════════════════════════════════════════════════════════
// STEP-BY-STEP STEPPER
// ══════════════════════════════════════════════════════════
let stepperLines = [];
let stepperPC = 0;
let stepperMemAccesses = 0;
let stepperStepCount = 0;
let stepperHalted = false;
let stepperRegsSnap = {};
let stepperLabels = {};

function updateStepperDiagram(instr, result = {}) {
  const op = (instr.trim().match(/^\w+/)?.[0] || '').toUpperCase();
  const reads = result.readAddrs || [];
  const writes = result.memWrites || [];
  const regWrites = result.regWrites || [];
  const isStack = op === 'PUSH' || op === 'POP';
  const isWrite = writes.length > 0 || ['STORE', 'ST', 'PUSH'].includes(op);
  const isRead = reads.length > 0 || ['LOAD', 'LD', 'POP'].includes(op);
  const isMemory = isRead || isWrite;
  const isBranch = /^(JMP|JZ|JG|CALL|RET)$/.test(op);
  const isAlu = /^(ADD|SUB|MUL|MPY|DIV|AND|OR|XOR|SHL|SHR|LSH|RSH|INC|DEC|NOT|NEG)$/.test(op);
  const nodes = ['pc', 'ir', 'cu', 'regs', 'alu', 'memreg', 'ram'];
  nodes.forEach(name => document.getElementById(`flow-${name}`)?.classList.remove('is-active', 'is-read', 'is-write'));
  ['fetch', 'control', 'alu', 'mem', 'ram'].forEach(name => document.getElementById(`flow-link-${name}`)?.classList.remove('is-active', 'is-read', 'is-write'));

  const active = name => document.getElementById(`flow-${name}`)?.classList.add('is-active');
  const link = (name, state = 'is-active') => document.getElementById(`flow-link-${name}`)?.classList.add(state);
  const summary = document.getElementById('step-flow-summary');
  const irValue = document.getElementById('flow-ir-value');
  const pcValue = document.getElementById('flow-pc-value');
  const setText = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };

  if (!instr.trim()) {
    ['flow-pc-value','flow-ir-value','flow-cu-value','flow-regs-value','flow-alu-value','flow-memreg-value','flow-ram-value'].forEach((id, i) => {
      setText(id, ['0','—','Lista','Sin cambios','En espera','Dirección / dato','Datos del programa'][i]);
    });
    setText('flow-ram-label', 'MEMORIA');
    setText('flow-ram-name', 'RAM');
    if (summary) summary.textContent = 'Esperando la primera instrucción';
  } else {
    ['pc','ir','cu'].forEach(active);
    link('fetch'); link('control');
    if (isMemory) ['memreg','ram'].forEach(active);
    if (isAlu || regWrites.length || isBranch) active('regs');
    if (isAlu) active('alu');
    if (isMemory) {
      const state = isWrite ? 'is-write' : 'is-read';
      ['memreg','ram'].forEach(name => document.getElementById(`flow-${name}`)?.classList.add(state));
      link('mem', state); link('ram', state);
    } else if (isAlu) {
      link('alu');
    }
    setText('flow-cu-value', `${op} · ${isMemory ? (isWrite ? 'escritura' : 'lectura') : isAlu ? 'operación ALU' : isBranch ? 'control de flujo' : 'registro'}`);
    setText('flow-regs-value', regWrites.length ? regWrites.map(w => `${w.reg} ← ${w.val}`).join(' · ') : (isAlu ? 'Operandos fuente' : 'Sin escritura'));
    const aluResult = regWrites[0] ? `${regWrites[0].reg} = ${regWrites[0].val}` : (isAlu ? op : 'No interviene');
    setText('flow-alu-value', aluResult);
    const addr = writes[0]?.addr ?? reads[0];
    const mdr = writes[0]?.val ?? (reads.length ? readMem(reads[0]) : null);
    setText('flow-ram-label', isStack ? 'PILA' : 'MEMORIA');
    setText('flow-ram-name', isStack ? 'STACK' : 'RAM');
    setText('flow-memreg-value', isStack ? `SP · ${stack.length} elemento${stack.length === 1 ? '' : 's'}` : addr === undefined ? 'Sin acceso a memoria' : `MAR 0x${addr.toString(16).toUpperCase()} · MDR ${mdr ?? '—'}`);
    setText('flow-ram-value', isStack ? `${stack.length} elemento${stack.length === 1 ? '' : 's'} en pila` : writes.length ? `MEM[0x${writes[0].addr.toString(16).toUpperCase()}] ← ${writes[0].val}` : reads.length ? `MEM[0x${reads[0].toString(16).toUpperCase()}] → ${mdr}` : 'Sin acceso en este paso');
    if (summary) summary.textContent = isStack ? (op === 'PUSH' ? 'El valor se agrega al tope de la pila' : 'El valor sale del tope de la pila') : isWrite ? 'El dato sale de la CPU y se guarda en RAM' : isRead ? 'El dato viaja desde RAM hacia un registro' : isAlu ? 'La ALU calcula con datos que ya están en registros' : isBranch ? 'La unidad de control decide la próxima instrucción' : op === 'HLT' ? 'El procesador detiene la ejecución' : 'La instrucción actualiza el estado del procesador';
  }

  if (irValue) irValue.textContent = instr.trim() ? instr.trim().slice(0, 20) : '—';
  if (pcValue) pcValue.textContent = String(stepperPC);
  const memory = document.getElementById('step-viz-memory');
  if (memory) {
    const hitAddresses = new Set([...reads, ...writes.map(w => w.addr)]);
    memory.innerHTML = Array.from({ length: 8 }, (_, i) => {
      const address = MEM_BASE + i;
      const name = varAtAddr(address);
      const hit = hitAddresses.has(address);
      return `<span class="step-memory-cell ${hit ? (writes.some(w => w.addr === address) ? 'is-write' : 'is-read') : ''}"><small>0x${address.toString(16).toUpperCase()}${name ? ` · ${escHtml(name)}` : ''}</small><strong>${escHtml(String(mem[i] ?? 0))}</strong></span>`;
    }).join('');
  }
}

function stepperReset() {
  stepperLines = (document.getElementById('stepper-code').value || '').split('\n');
  stepperPC = 0;
  stepperMemAccesses = 0;
  stepperStepCount = 0;
  stepperHalted = false;
  stepperLabels = {};
  // Parse labels
  stepperLines.forEach((line, i) => {
    const m = line.trim().match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*/);
    if (m) stepperLabels[m[1].toLowerCase()] = i;
  });
  regs = createRegs();
  stack = [];
  modifiedRegs.clear(); highlightedRegs.clear(); modifiedMem.clear(); highlightedMem.clear();
  renderRegs(); renderMemGrid();
  document.getElementById('step-trace').innerHTML = '';
  document.getElementById('step-pc').textContent = '0';
  document.getElementById('step-count').textContent = '0';
  document.getElementById('step-mem-count').textContent = '0';
  document.getElementById('step-instr-text').textContent = '—';
  document.getElementById('step-instr-effect').textContent = '';
  document.getElementById('step-halted-badge').style.display = 'none';
  document.getElementById('step-btn').disabled = false;
  updateSVGRegs();
  updateSVGMem();
  updateStepperDiagram('', {});
  highlightStepperLine(-1);
}

function stepperLoad() {
  const code = document.getElementById('code-editor').value;
  document.getElementById('stepper-code').value = code;
  stepperReset();
}

function highlightStepperLine(lineIdx) {
  const ta = document.getElementById('stepper-code');
  if (!ta || lineIdx < 0) return;
  // Scroll textarea to line
  const lines = ta.value.split('\n');
  let charPos = 0;
  for (let i = 0; i < lineIdx && i < lines.length; i++) charPos += lines[i].length + 1;
  ta.focus();
  ta.setSelectionRange(charPos, charPos + (lines[lineIdx]||'').length);
}

function stepperNext() {
  if (stepperHalted) return;
  if (!stepperLines.length) {
    stepperLines = (document.getElementById('stepper-code').value || '').split('\n');
    if (!stepperLines.length) return;
  }

  // Skip empty/comment/label lines
  let skipped = 0;
  while (stepperPC < stepperLines.length) {
    const line = stepperLines[stepperPC];
    const trimmed = line?.trim() || '';
    if (!trimmed || trimmed.startsWith(';') || /^[a-zA-Z_][a-zA-Z0-9_]*:\s*$/.test(trimmed)) {
      stepperPC++;
      skipped++;
      if (skipped > stepperLines.length) break;
      continue;
    }
    break;
  }

  if (stepperPC >= stepperLines.length) {
    stepperHalted = true;
    document.getElementById('step-halted-badge').style.display = 'inline-flex';
    document.getElementById('step-instr-text').textContent = '— fin de programa —';
    document.getElementById('step-instr-effect').textContent = '';
    document.getElementById('step-btn').disabled = true;
    return;
  }

  const line = stepperLines[stepperPC];
  const ci = line.indexOf(';');
  let clean = (ci >= 0 ? line.slice(0, ci) : line).trim();
  const lblMatch = clean.match(/^([a-zA-Z_][a-zA-Z0-9_]*):\s*(.*)/);
  if (lblMatch) {
    clean = lblMatch[2].trim();
  }
  if (!clean) { stepperPC++; stepperNext(); return; }

  highlightStepperLine(stepperPC);

  modifiedRegs.clear(); highlightedRegs.clear(); modifiedMem.clear(); highlightedMem.clear();
  const result = executeInstruction(clean);

  // Apply results
  let jumped = false;
  let nextPC = stepperPC + 1;
  if (result.ok) {
    result.regWrites?.forEach(w => { regs[w.reg] = w.val; modifiedRegs.add(w.reg); });
    result.memWrites?.forEach(w => { writeMem(w.addr, w.val); modifiedMem.add(w.addr); });
    const memAccess = (result.readAddrs?.length || 0) + (result.memWrites?.length || 0);
    stepperMemAccesses += memAccess;

    // Handle 0CUNS control-flow jumps in stepper
    if (ARCH_DEFS[currentArch]?.ocuns) {
      const tokens = clean.split(/\s+/);
      const op = tokens[0].toUpperCase();
      const args = tokens.slice(1).join(' ').split(',').map(t => t.trim()).filter(Boolean);
      const resolveStepperTarget = (tok) => {
        if (!tok) return null;
        const t = tok.trim();
        if (stepperLabels[t.toLowerCase()] !== undefined) return stepperLabels[t.toLowerCase()];
        if (/^0x[0-9a-f]+$/i.test(t)) return parseInt(t, 16);
        const n = parseInt(t, 10);
        return isNaN(n) ? null : n;
      };
      if (op === 'JZ') {
        const rd = args[0]?.toUpperCase();
        const target = resolveStepperTarget(args[1]);
        if (rd && (regs[rd] || 0) === 0 && target !== null) { nextPC = target; jumped = true; }
      } else if (op === 'JG') {
        const rd = args[0]?.toUpperCase();
        const target = resolveStepperTarget(args[1]);
        if (rd && toSigned16(regs[rd] || 0) > 0 && target !== null) { nextPC = target; jumped = true; }
      } else if (op === 'JMP') {
        const rd = args[0]?.toUpperCase();
        if (rd && regs[rd] !== undefined) { nextPC = regs[rd]; jumped = true; }
      } else if (op === 'CALL') {
        const rd = args[0]?.toUpperCase();
        const target = resolveStepperTarget(args[1]);
        if (rd && target !== null) {
          regs[rd] = stepperPC + 1;
          modifiedRegs.add(rd);
          result.regWrites = [{ reg: rd, val: regs[rd] }];
          nextPC = target;
          jumped = true;
        }
      }
    }
  }

  stepperStepCount++;
  stepperPC = nextPC;

  // Check HLT
  if (result.msg?.includes('hlt') || result.msg?.includes('HLT') || result.msg?.includes('detenida')) {
    stepperHalted = true;
    document.getElementById('step-halted-badge').style.display = 'inline-flex';
    document.getElementById('step-btn').disabled = true;
  }

  // Update UI
  document.getElementById('step-pc').textContent = stepperPC;
  document.getElementById('step-count').textContent = stepperStepCount;
  document.getElementById('step-mem-count').textContent = stepperMemAccesses;
  document.getElementById('step-instr-text').textContent = clean;
  document.getElementById('step-instr-effect').textContent = result.ok ? (result.msg || '') : ('✗ ' + (result.err || ''));
  document.getElementById('step-instr-effect').style.color = result.ok ? 'var(--text3)' : 'var(--pink)';

  // Add to trace
  const trace = document.getElementById('step-trace');
  const stepColor = result.ok ? 'var(--green)' : 'var(--pink)';
  const traceItem = document.createElement('div');
  traceItem.style.cssText = 'display:flex;gap:8px;align-items:flex-start;padding:6px 10px;background:var(--bg2);border:1px solid var(--border);border-radius:5px;animation:flash 0.3s';
  traceItem.innerHTML = `
    <span style="font-family:var(--mono);font-size:9px;color:var(--text3);min-width:24px;padding-top:2px">${stepperStepCount}</span>
    <div style="flex:1">
      <code style="font-family:var(--mono);font-size:11px;color:var(--cyan);background:rgba(88,166,255,0.07);padding:1px 7px;border-radius:3px">${escHtml(clean)}</code>
      <div style="font-family:var(--mono);font-size:10px;color:${stepColor};margin-top:3px">${escHtml(result.ok ? (result.explain || result.msg || '') : (result.err || ''))}</div>
    </div>`;
  trace.prepend(traceItem);

  renderRegs(); renderMemGrid();
  updateSVGRegs();
  updateSVGMem();
  updateSVGStep(clean, result);
  updateStepperDiagram(clean, result);
}

function stepperRunAll() {
  stepperReset();
  let guard = 0;
  while (!stepperHalted && stepperPC < stepperLines.length + 1 && guard < 200) {
    stepperNext();
    guard++;
  }
}

