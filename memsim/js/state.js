// ══════════════════════════════════════════════════════════
// STATE
// ══════════════════════════════════════════════════════════
const MEM_SIZE = 32;
const MEM_BASE = 0x10;
let mem = new Array(MEM_SIZE).fill(0);
function createRegs(arch = currentArch) {
  const count = (arch === 'ocuns') ? 16 : 8;
  const r = {};
  for (let i = 0; i < count; i++) r['R' + i] = 0;
  return r;
}
let regs = createRegs('risc');
// Variable addresses (fixed offsets from base) — now dynamic
let vars = { a: MEM_BASE+0, b: MEM_BASE+2, c: MEM_BASE+4, d: MEM_BASE+6 };
let varNames = ['a','b','c','d']; // ordered list

// Stack for 0-address architecture
let stack = [];

// Variable color palette for UI
const VAR_COLORS = ['#ffa657','#58a6ff','#3fb950','#f78166','#bc8cff','#e3b341','#56d4dd','#ff79c6','#50fa7b','#8be9fd'];
function varColor(name) { const i = varNames.indexOf(name); return VAR_COLORS[i % VAR_COLORS.length] || VAR_COLORS[0]; }

let highlightedRegs = new Set();
let modifiedRegs = new Set();
let highlightedMem = new Set();
let modifiedMem = new Set();

let solvedCount = 0;
let currentChallenge = null;
let currentStepIdx = 0;
let currentOutTab = 'exec';
let currentArch = 'risc';

// ══════════════════════════════════════════════════════════
// ARCHITECTURE DEFINITIONS
// ══════════════════════════════════════════════════════════
const ARCH_DEFS = {
  risc: {
    name: 'RISC',
    color: '#3fb950',
    desc: 'Load/Store puro. Solo LOAD/STORE acceden a memoria. ALU trabaja exclusivamente con registros. Instrucciones de tamaño fijo.',
    rules: 'Solo LOAD y STORE tocan memoria. ADD/SUB/MUL/etc. solo aceptan registros o inmediatos.',
    instrFormat: 'OP Rdest, Rsrc1, Rsrc2  (3 operandos)',
    examples: ['LOAD R1, a', 'LOAD R2, b', 'ADD R3, R1, R2', 'STORE R3, c'],
    aluMemAllowed: false,
    maxAluOperands: 3,
  },
  cisc: {
    name: 'CISC',
    color: '#bc8cff',
    desc: 'Instrucciones complejas. La ALU puede operar directamente sobre memoria. Menos instrucciones, más potentes. Tamaño variable.',
    rules: 'Libre acceso a memoria desde cualquier instrucción.',
    instrFormat: 'OP Rdest, src1, src2  (mem directo permitido)',
    examples: ['ADD R1, a, b', 'MUL R2, R1, c', 'STORE R2, d'],
    aluMemAllowed: true,
    maxAluOperands: 3,
  },
  addr0: {
    name: '0 Direcciones (Pila)',
    color: '#e06c75',
    desc: 'Arquitectura de pila. Sin operandos explícitos. PUSH/POP mueven datos. Las operaciones toman los dos valores del tope de la pila.',
    rules: 'Sin operandos explícitos en ALU. PUSH var carga en pila. POP var descarga. ADD toma TOS y TOS-1.',
    instrFormat: 'OP  (sin operandos — usa la pila implícita)',
    examples: ['PUSH a', 'PUSH b', 'ADD', 'POP c'],
    aluMemAllowed: false,
    maxAluOperands: 0,
    stackBased: true,
  },
  addr1: {
    name: '1 Dirección',
    color: '#ffa657',
    desc: 'Arquitectura acumuladora. Un registro implícito (ACC) recibe todos los resultados. Cada instrucción solo tiene 1 operando explícito.',
    rules: 'Solo 1 operando explícito. El resultado siempre va al acumulador (R0=ACC). El segundo operando siempre es ACC implícito.',
    instrFormat: 'OP src  (ACC = ACC OP src)',
    examples: ['LOAD a', 'ADD b', 'STORE c'],
    aluMemAllowed: true,
    maxAluOperands: 1,
    accumulator: true,
  },
  addr1_5: {
    name: '1.5 Direcciones',
    color: '#58a6ff',
    desc: 'Un operando explícito, un registro implícito (acumulador o registro fijo). Similar al de 1 dir. pero con registro destino explícito.',
    rules: 'Un destino explícito (registro), un operando de memoria. ADD Rd, mem → Rd = Rd + MEM[mem].',
    instrFormat: 'OP Rdest, src  (Rdest = Rdest OP src)',
    examples: ['LOAD R1, a', 'ADD R1, b', 'STORE R1, c'],
    aluMemAllowed: true,
    maxAluOperands: 2,
    selfModify: true,
  },
  addr2: {
    name: '2 Direcciones',
    color: '#e3b341',
    desc: 'Dos operandos explícitos. El destino también es uno de los fuentes (instrucciones destructivas). Estilo x86/ARM antiguo.',
    rules: 'ADD Rd, src → Rd = Rd + src. El destino se sobreescribe. src puede ser registro o memoria.',
    instrFormat: 'OP Rdest, src  (Rdest = Rdest OP src)',
    examples: ['LOAD R1, a', 'LOAD R2, b', 'ADD R1, R2', 'STORE R1, c'],
    aluMemAllowed: true,
    maxAluOperands: 2,
  },
  addr3: {
    name: '3 Direcciones',
    color: '#f78166',
    desc: 'Tres operandos explícitos (destino + dos fuentes). Arquitectura más general. Sin restricciones en load/store adicional.',
    rules: 'ADD Rd, Rs1, Rs2. Los tres operandos son explícitos. Igual a RISC pero sin restricción de load/store.',
    instrFormat: 'OP Rdest, src1, src2  (cualquier operando)',
    examples: ['ADD R3, a, b', 'MUL R4, R3, c', 'STORE R4, d'],
    aluMemAllowed: true,
    maxAluOperands: 3,
  },
  ocuns: {
    name: '0CUNS',
    color: '#22d3ee',
    desc: 'ISA educativa de 16 bits. 16 opcodes (0x0–0xF). Registros R0–R15. 3 formatos: I (ALU/MEM), II (lda/saltos/call), III (jmp/inc/dec/hlt). Sin mpy/mul — multiplicar con lsh+add.',
    rules: 'Formato I: add/sub/and/xor/lsh/rsh Rd,Rs,Rt · load Rd,off(Rs) · store Rs,off(Rd). Formato II: lda Rd,inm · jz/jg Rd,etiq · call Rd,etiq. Formato III: jmp Rd · inc/dec Rd · hlt. NO existe mpy/mul/div.',
    instrFormat: 'F-I: op Rd,Rs,Rt  |  F-II: op Rd,addr  |  F-III: op Rd  |  hlt',
    examples: ['lda R0, 16', 'load R2, 0(R0)', 'add R4, R2, R3', 'lsh R5, R2, R3', 'jz R4, fin', 'call R7, sub1', 'inc R1', 'hlt'],
    aluMemAllowed: false,
    maxAluOperands: 3,
    ocuns: true,
  }
};

function setArch(arch) {
  currentArch = arch;
  regs = createRegs(arch);
  modifiedRegs.clear(); highlightedRegs.clear();
  if (typeof renderRegs === 'function') renderRegs();
  const def = ARCH_DEFS[arch];
  // Update body theme class
  document.body.className = `arch-${arch}`;
  // Update select color
  const sel = document.getElementById('arch-select');
  if (sel) sel.style.borderColor = def.color;
  // Update dot
  const dot = document.getElementById('arch-info-dot');
  if (dot) { dot.style.background = def.color; dot.style.boxShadow = `0 0 8px ${def.color}88`; }
  // Update banner
  const banner = document.getElementById('arch-banner');
  banner.className = 'arch-banner active';
  banner.style.background = `${def.color}08`;
  banner.style.borderBottomColor = `${def.color}22`;
  banner.innerHTML = `
    <div class="arch-banner-dot" style="background:${def.color}"></div>
    <strong style="color:${def.color}">${def.name}</strong>
    <span class="arch-banner-desc"> — ${def.desc}</span>
    <span style="margin-left:auto;font-family:var(--mono);font-size:9px;color:var(--text3);background:var(--bg3);border:1px solid var(--border);padding:2px 8px;border-radius:4px;white-space:nowrap">${def.instrFormat}</span>
  `;
  // Update badge in editor
  const badge = document.getElementById('sandbox-arch-badge');
  if (badge) {
    badge.textContent = def.name;
    badge.style.background = `${def.color}18`;
    badge.style.borderColor = `${def.color}55`;
    badge.style.color = def.color;
  }
  // Update ops arch label
  const opsLabel = document.getElementById('ops-arch-label');
  if (opsLabel) { opsLabel.textContent = def.name; opsLabel.style.color = def.color; }
  // Update textarea placeholder
  const ed = document.getElementById('code-editor');
  if (ed) {
    const placeholders = {
      risc: `; RISC — Load/Store. ALU trabaja SOLO con registros.\n; Variables: a, b, c, d  |  Registros: R0-R7\n\nLOAD R1, a       ; R1 = MEM[a]\nLOAD R2, b       ; R2 = MEM[b]\nADD  R3, R1, R2  ; R3 = R1 + R2  (solo registros)\nSTORE R3, c      ; MEM[c] = R3`,
      cisc: `; CISC — ALU puede operar directo desde memoria.\n; Variables: a, b, c, d  |  Registros: R0-R7\n\nADD  R1, a, b    ; R1 = MEM[a] + MEM[b]\nSTORE R1, c      ; MEM[c] = R1`,
      addr0: `; 0-dir (Pila/Stack). Sin operandos explícitos en ALU.\n; PUSH/POP mueven datos. Las ops usan TOS implícitamente.\n; Alias: mpy = MUL, dup = DUP  (case-insensitive)\n\nPUSH a           ; pila ← MEM[a]\nPUSH b           ; pila ← MEM[b]\nADD              ; pila: toma 2, empuja suma\nPOP  c           ; MEM[c] ← cima de pila\n\n; Con DUP: c = (a+b)²\n; PUSH a\n; PUSH b\n; ADD   ; a+b\n; DUP   ; duplica TOS\n; MPY   ; (a+b)²\n; POP c`,
      addr1: `; 1-dir (Acumulador). Solo 1 operando explícito.\n; El ACC (R0) es siempre el destino implícito.\n\nLOAD a           ; ACC = MEM[a]\nADD  b           ; ACC = ACC + MEM[b]\nSTORE c          ; MEM[c] = ACC`,
      addr1_5: `; 1.5-dir. Destino explícito, pero es destructivo.\n; OP Rd, src  →  Rd = Rd OP src\n\nLOAD R1, a       ; R1 = MEM[a]\nADD  R1, b       ; R1 = R1 + MEM[b]\nSTORE R1, c      ; MEM[c] = R1`,
      addr2: `; 2-dir. Dos operandos, destino sobrescrito.\n; OP Rd, src  →  Rd = Rd + src\n\nLOAD R1, a       ; R1 = MEM[a]\nLOAD R2, b       ; R2 = MEM[b]\nADD  R1, R2      ; R1 = R1 + R2 (R1 sobrescrito)\nSTORE R1, c      ; MEM[c] = R1`,
      addr3: `; 3-dir. Tres operandos independientes.\n; OP Rd, src1, src2  →  Rd = src1 OP src2\n\nADD  R3, a, b    ; R3 = MEM[a] + MEM[b]\nSTORE R3, c      ; MEM[c] = R3`,
      ocuns: `; ══════════════════════════════════════════
; 0CUNS — ISA educativa de 16 bits
; Instrucciones de 16 bits · Registros R0-R15
; ══════════════════════════════════════════
;
; FORMATO I  — op(4) d(4) s(4) t(4)  — ALU y MEM
;   add  Rd, Rs, Rt     ; Rd = Rs + Rt
;   sub  Rd, Rs, Rt     ; Rd = Rs - Rt
;   and  Rd, Rs, Rt     ; Rd = Rs AND Rt
;   xor  Rd, Rs, Rt     ; Rd = Rs XOR Rt
;   lsh  Rd, Rs, Rt     ; Rd = Rs << Rt  (shift izquierda)
;   rsh  Rd, Rs, Rt     ; Rd = Rs >> Rt  (shift derecha)
;   load Rd, off(Rs)    ; Rd = MEM[Rs + off]
;   store Rs, off(Rd)   ; MEM[Rd + off] = Rs
;
; FORMATO II — op(4) d(4) addr(8)    — Saltos y lda
;   lda  Rd, inm        ; Rd = inm  (inmediato 8 bits)
;   jz   Rd, etiq       ; si Rd == 0 → PC = etiq
;   jg   Rd, etiq       ; si Rd >  0 → PC = etiq
;   call Rd, etiq       ; Rd = PC+1 (retorno), PC = etiq
;
; FORMATO III — op(4) d(4) 00000000  — Sin fuentes
;   jmp  Rd             ; PC = Rd  (retorno de subrutina)
;   inc  Rd             ; Rd = Rd + 1
;   dec  Rd             ; Rd = Rd - 1
;   hlt                 ; detiene la CPU
;
; NOTA: 0CUNS NO tiene mpy/mul ni div.
;       Multiplicar: usar lsh + add  (ej: x4 = lsh Rd,Rs,#2)
; ══════════════════════════════════════════

lda   R0, 16         ; R0 = 0x10 (dirección base)
load  R2, 0(R0)      ; R2 = MEM[R0+0] = a
load  R3, 2(R0)      ; R3 = MEM[R0+2] = b
add   R4, R2, R3     ; R4 = a + b
store R4, 4(R0)      ; MEM[R0+4] = R4  →  c = a + b
hlt`,
    };
    ed.placeholder = placeholders[arch] || placeholders.risc;
  }
  buildRefChips();
  buildPresetsDropdown();
  renderOpsTable();
  // Refresh challenge for new arch
  if (document.getElementById('tab-exercise')?.classList.contains('active')) newChallenge();
}

