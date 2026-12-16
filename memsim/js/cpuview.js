// ══════════════════════════════════════════════════════════
// CPU VISUAL — SVG update functions
// ══════════════════════════════════════════════════════════
function updateSVGRegs() {
  const regIds = ['R0','R1','R2','R3','R4','R5','R6','R7'];
  regIds.forEach((r, i) => {
    const el = document.getElementById(`svg-r${i}`);
    if (el) {
      el.textContent = regs[r] ?? 0;
      el.style.fill = modifiedRegs.has(r) ? '#3fb950' : '#e6edf3';
    }
  });
  const pcEl = document.getElementById('svg-pc-val');
  if (pcEl) pcEl.textContent = String(stepperPC).padStart(4,'0');
}

function updateSVGMem() {
  const container = document.getElementById('svg-mem-cells');
  if (!container) return;
  let html = '';
  // Show first 12 memory cells (most relevant)
  const maxShow = 12;
  for (let i = 0; i < maxShow; i++) {
    const addr = MEM_BASE + i;
    const val = mem[i] ?? 0;
    const vname = varAtAddr(addr);
    const isMod = modifiedMem.has(addr);
    const col = isMod ? '#3fb950' : (vname ? '#ffa657' : '#8b949e');
    const bgCol = isMod ? 'rgba(63,185,80,0.12)' : (vname ? 'rgba(255,166,87,0.08)' : 'transparent');
    const y = i * 20;
    html += `<rect class="svg-memory-cell${isMod ? ' mem-updated' : ''}" data-addr="${addr}" x="0" y="${y}" width="200" height="18" rx="3" fill="${bgCol}" stroke="${isMod ? '#3fb950' : '#30363d'}" stroke-width="${isMod ? 1.5 : 0.5}"/>`;
    html += `<text x="5" y="${y+13}" font-family="IBM Plex Mono,monospace" font-size="8" fill="#484f58">${addr.toString(16).toUpperCase()}</text>`;
    html += `<text x="45" y="${y+13}" font-family="IBM Plex Mono,monospace" font-size="9" fill="${col}" font-weight="${isMod ? 'bold' : 'normal'}">${val}</text>`;
    if (vname) html += `<text x="80" y="${y+13}" font-family="IBM Plex Mono,monospace" font-size="8" fill="#ffa657">[${vname}]</text>`;
  }
  container.innerHTML = html;
}

function updateSVGStep(instr, result) {
  // Update IR
  const irEl = document.getElementById('svg-ir-val');
  if (irEl) { irEl.textContent = instr.slice(0, 14); }
  // Update MAR with last read/write address
  const marEl = document.getElementById('svg-mar');
  const lastAddr = result.memWrites?.[0]?.addr ?? result.readAddrs?.[0];
  if (marEl) marEl.textContent = lastAddr !== undefined ? '0x'+lastAddr.toString(16).toUpperCase() : '—';
  const memCells = document.querySelectorAll('#svg-mem-cells [data-addr]');
  memCells.forEach(cell => cell.classList.remove('mem-read', 'mem-write'));
  result.readAddrs?.forEach(addr => document.querySelector(`#svg-mem-cells [data-addr="${addr}"]`)?.classList.add('mem-read'));
  result.memWrites?.forEach(write => document.querySelector(`#svg-mem-cells [data-addr="${write.addr}"]`)?.classList.add('mem-write'));
  // Update MDR
  const mdrEl = document.getElementById('svg-mdr');
  if (mdrEl) {
    const mdrVal = result.memWrites?.[0]?.val ?? (result.readAddrs?.[0] !== undefined ? readMem(result.readAddrs[0]) : null);
    mdrEl.textContent = mdrVal !== null && mdrVal !== undefined ? String(mdrVal) : '—';
  }
  // Update ALU op display
  const tokens = instr.trim().split(/\s+/);
  const op = tokens[0].toUpperCase();
  const isMemory = (result.readAddrs?.length || 0) > 0 || (result.memWrites?.length || 0) > 0 || ['LOAD','LD','STORE','ST','PUSH','POP'].includes(op);
  const isWrite = (result.memWrites?.length || 0) > 0 || ['STORE','ST','PUSH'].includes(op);
  const isAlu = /^(ADD|SUB|MUL|MPY|DIV|AND|OR|XOR|SHL|SHR|LSH|RSH|INC|DEC|NOT|NEG)$/.test(op);
  ['cpu-pc','cpu-ir','cpu-cu','cpu-regs','cpu-mar','cpu-mdr','cpu-alu','cpu-mem'].forEach(id => {
    const component = document.getElementById(id);
    if (component) component.classList.remove('cpu-hot', 'cpu-hot-mem', 'cpu-read', 'cpu-write');
  });
  ['bus-data','bus-addr'].forEach(id => document.getElementById(id)?.classList.remove('bus-hot','bus-read','bus-write'));
  ['cpu-pc','cpu-ir','cpu-cu'].forEach(id => document.getElementById(id)?.classList.add('cpu-hot'));
  if (isMemory) {
    ['cpu-mar','cpu-mdr','cpu-mem','cpu-regs'].forEach(id => document.getElementById(id)?.classList.add('cpu-hot-mem', isWrite ? 'cpu-write' : 'cpu-read'));
    document.getElementById('bus-data')?.classList.add('bus-hot', isWrite ? 'bus-write' : 'bus-read');
    document.getElementById('bus-addr')?.classList.add('bus-hot', isWrite ? 'bus-write' : 'bus-read');
  } else if (isAlu) {
    ['cpu-regs','cpu-alu'].forEach(id => document.getElementById(id)?.classList.add('cpu-hot'));
    document.getElementById('bus-data')?.classList.add('bus-hot');
  } else {
    document.getElementById('cpu-regs')?.classList.add('cpu-hot');
  }
  const aluOps = {ADD:'+',SUB:'−',MUL:'×',DIV:'÷',AND:'AND',OR:'OR',XOR:'XOR',SHL:'<<',SHR:'>>',LSH:'<<',RSH:'>>',INC:'+1',DEC:'−1'};
  const aluOpEl = document.getElementById('svg-alu-op');
  const aluResEl = document.getElementById('svg-alu-res');
  if (aluOpEl && aluOps[op]) {
    aluOpEl.textContent = aluOps[op];
    aluOpEl.style.fill = '#3fb950';
  } else if (aluOpEl) {
    aluOpEl.textContent = (op === 'LOAD' || op === 'LD' || op === 'LDA') ? '📥' : (op === 'STORE' || op === 'ST') ? '📤' : op;
    aluOpEl.style.fill = '#8b949e';
  }
  if (aluResEl) {
    const rw = result.regWrites?.[0];
    aluResEl.textContent = rw ? `${rw.reg}=${rw.val}` : '—';
  }
  const cycleStatus = document.getElementById('cpu-cycle-status');
  if (cycleStatus) cycleStatus.textContent = `${op} · ${isMemory ? (isWrite ? 'escribe en RAM' : 'lee desde RAM') : isAlu ? 'operación en ALU' : 'control / registros'}`;
}

// ══════════════════════════════════════════════════════════
// CPU COMPONENT INFO
// ══════════════════════════════════════════════════════════
const CPU_COMPONENT_INFO = {
  pc: {
    title: 'PC — Program Counter (Contador de Programa)',
    color: 'var(--green)',
    desc: 'El PC es un registro especial que almacena la dirección de la próxima instrucción a ejecutar. En cada ciclo de fetch, su valor se copia en el MAR y luego se incrementa automáticamente (PC++). En saltos (JZ, JG, JMP), el PC se carga con la dirección destino.',
    fields: [
      { label:'Tamaño', val:'16 bits en 0CUNS, 32-64 bits en CPUs modernas' },
      { label:'Se actualiza', val:'PC++ al final del fetch, o PC=target en saltos' },
      { label:'Ejemplo', val:'Si PC=3, la próxima instrucción es la línea 3 del código' },
    ]
  },
  ir: {
    title: 'IR — Instruction Register (Registro de Instrucción)',
    color: 'var(--yellow)',
    desc: 'El IR almacena la instrucción que fue traída de memoria por el fetch. La Unidad de Control la lee para decodificarla: identifica el opcode (qué operación es), los registros fuente/destino, y los operandos inmediatos o de memoria.',
    fields: [
      { label:'Contenido', val:'Instrucción completa en binario: opcode + operandos' },
      { label:'En 0CUNS', val:'Instrucción de 16 bits: 4 campos de 4 bits cada uno' },
      { label:'Quién lee', val:'Unidad de Control (decodificación)' },
    ]
  },
  cu: {
    title: 'CU — Unidad de Control',
    color: 'var(--purple)',
    desc: 'La Unidad de Control es el "cerebro" de la CPU. Lee el IR, identifica la operación, y genera todas las señales de control necesarias para que los otros componentes (ALU, registros, memoria) actúen correctamente. No procesa datos: solo coordina.',
    fields: [
      { label:'Función', val:'Decodificar instrucciones y generar señales de control' },
      { label:'Tipo', val:'Cableada (RISC) o Microprogramada (CISC)' },
      { label:'Señales', val:'read_MEM, write_MEM, ALU_op, reg_select, etc.' },
    ]
  },
  regs: {
    title: 'Banco de Registros (Register File)',
    color: 'var(--cyan)',
    desc: 'Los registros son la memoria más rápida y pequeña de la CPU — están dentro del chip. En RISC (R0-R7), la ALU solo puede operar sobre registros. En 1-dir, R0 es el Acumulador (ACC). Los accesos a registros no cuentan como accesos a memoria.',
    fields: [
      { label:'Velocidad', val:'1 ciclo de reloj (sin latencia)' },
      { label:'Capacidad', val:'8 registros × 16 bits = 128 bits en este simulador' },
      { label:'RISC vs CISC', val:'RISC tiene más registros, CISC tiene menos' },
      { label:'Acceso a MEM', val:'0 — los registros están en la CPU' },
    ]
  },
  mar: {
    title: 'MAR — Memory Address Register',
    color: 'var(--orange)',
    desc: 'El MAR es el registro que contiene la dirección de memoria a la que se quiere acceder. Cuando la CPU quiere leer o escribir en RAM, primero pone la dirección en el MAR, luego activa la señal de lectura/escritura. El bus de dirección lleva el valor del MAR hasta la memoria.',
    fields: [
      { label:'Función', val:'Almacenar la dirección para acceder a RAM' },
      { label:'Bus', val:'Se conecta al BUS DE DIRECCIÓN' },
      { label:'Cuándo se usa', val:'En LOAD, STORE, y fetch de instrucciones' },
      { label:'Acceso a MEM', val:'1 ciclo de propagación por el bus' },
    ]
  },
  mdr: {
    title: 'MDR — Memory Data Register',
    color: 'var(--pink)',
    desc: 'El MDR es el registro que contiene el dato que fue leído de memoria (después de un LOAD o fetch) o el dato que se va a escribir (antes de un STORE). Actúa como buffer entre la CPU y la RAM. El bus de datos lo conecta con la memoria.',
    fields: [
      { label:'En LOAD', val:'MDR ← MEM[MAR]  (recibe el dato de memoria)' },
      { label:'En STORE', val:'MEM[MAR] ← MDR  (envía el dato a memoria)' },
      { label:'Bus', val:'Se conecta al BUS DE DATOS (bidireccional)' },
      { label:'En fetch', val:'MDR recibe la instrucción, luego va al IR' },
    ]
  },
  alu: {
    title: 'ALU — Unidad Aritmético-Lógica',
    color: 'var(--green)',
    desc: 'La ALU es donde se hacen los cálculos. Opera sobre los valores de los registros (y en CISC, también de memoria). Sus operaciones incluyen: ADD, SUB, MUL, DIV, AND, OR, XOR, SHL, SHR. El resultado puede ir a un registro destino o compararse para un salto.',
    fields: [
      { label:'Operaciones', val:'Aritméticas: +, −, ×, ÷  |  Lógicas: AND, OR, XOR, NOT' },
      { label:'RISC', val:'Solo opera sobre registros. Cero accesos a MEM.' },
      { label:'CISC', val:'Puede operar con operandos de memoria (más lento).' },
      { label:'Flags', val:'Genera Zero Flag, Carry, Overflow, Negative para saltos' },
    ]
  },
  mem: {
    title: 'Memoria RAM (Random Access Memory)',
    color: 'var(--cyan)',
    desc: 'La RAM almacena el programa y los datos. Cada celda tiene una dirección única. Acceder a memoria es mucho más lento que acceder a registros (100-1000× más lento). Por eso RISC solo accede a memoria con LOAD/STORE, y mantiene los datos en registros.',
    fields: [
      { label:'Capacidad', val:'32 words × 16 bits en este simulador' },
      { label:'Base', val:'Dirección 0x10 (16 decimal)' },
      { label:'Latencia', val:'~100 ciclos en una CPU real vs 1 ciclo para registros' },
      { label:'Acceso', val:'MAR → dirección | MDR ← dato (read) | MDR → dato (write)' },
    ]
  },
};

function showCpuInfo(component) {
  const panel = document.getElementById('cpu-info-panel');
  const info = CPU_COMPONENT_INFO[component];
  if (!info) return;
  panel.style.display = 'block';
  const fieldsHtml = info.fields.map(f => `
    <div style="display:flex;gap:8px;margin-bottom:4px">
      <span style="font-family:var(--mono);font-size:10px;color:var(--text3);min-width:120px;flex-shrink:0">${escHtml(f.label)}:</span>
      <span style="font-family:var(--mono);font-size:10px;color:var(--text2)">${escHtml(f.val)}</span>
    </div>`).join('');
  panel.querySelector('#cpu-info-content').innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
      <div style="width:10px;height:10px;border-radius:50%;background:${info.color};flex-shrink:0"></div>
      <div style="font-size:13px;font-weight:700;color:${info.color}">${escHtml(info.title)}</div>
    </div>
    <div style="font-size:12px;color:var(--text2);line-height:1.7;margin-bottom:12px">${escHtml(info.desc)}</div>
    <div style="background:var(--bg3);border:1px solid var(--border);border-radius:6px;padding:10px 14px">${fieldsHtml}</div>`;
}

const FDE_INFO = {
  fetch: {
    title: 'FETCH (Búsqueda)',
    color: 'var(--cyan)',
    text: `El fetch es el primer paso del ciclo: la CPU busca la instrucción en memoria.

1. PC → MAR: se copia el valor del PC (contador de programa) en el MAR (registro de dirección de memoria).
2. MEM[MAR] → MDR: la memoria lee la dirección del MAR y pone el dato (la instrucción) en el MDR.
3. MDR → IR: el contenido del MDR se copia en el IR (registro de instrucción).
4. PC++: el PC se incrementa para apuntar a la próxima instrucción.

En cada LOAD/STORE también hay un fetch de dato adicional, lo que genera accesos a memoria extra.`
  },
  decode: {
    title: 'DECODE (Decodificación)',
    color: 'var(--purple)',
    text: `El decode es cuando la Unidad de Control analiza la instrucción del IR y decide qué hacer.

1. Identifica el opcode (ej: 0001 = LOAD en 0CUNS, o el mnemónico ADD/SUB/etc.)
2. Identifica los registros fuente (Rs, Rt) y destino (Rd)
3. Identifica si hay operando inmediato, dirección de memoria, o desplazamiento
4. Genera señales de control internas: "activa ALU para suma", "lee de memoria", "escribe en Rd"
5. En CISC: este paso puede tomar varios ciclos por instrucciones complejas
6. En RISC: siempre 1 ciclo (instrucciones de tamaño fijo facilitan el decode)`
  },
  execute: {
    title: 'EXECUTE (Ejecución)',
    color: 'var(--green)',
    text: `El execute es cuando la CPU realmente hace el trabajo de la instrucción.

Para instrucciones ALU (ADD, SUB, MUL, etc.):
• La ALU toma los valores de los registros fuente
• Realiza la operación indicada
• Escribe el resultado en el registro destino
• Actualiza flags (Zero, Carry, Overflow)

Para instrucciones de memoria (LOAD, STORE):
• MAR ← dirección de la variable/registro
• LOAD: MEM[MAR] → MDR → Rd  (1 acceso a memoria)
• STORE: Rs → MDR → MEM[MAR]  (1 acceso a memoria)

Para saltos (JZ, JG, JMP):
• Evalúa la condición (flag Zero, flag Greater)
• Si es verdadera: PC ← dirección destino
• Si es falsa: PC ya apunta a la siguiente instrucción (PC++ en fetch)`
  }
};

function showFDE(phase) {
  const panel = document.getElementById('fde-info');
  const info = FDE_INFO[phase];
  if (!info) return;
  panel.style.display = 'block';
  panel.style.borderColor = info.color.replace('var(--','rgba(').replace(')','').split(',')[0];
  document.getElementById('fde-info-text').innerHTML = `
    <div style="font-size:12px;font-weight:700;color:${info.color};margin-bottom:8px">${escHtml(info.title)}</div>
    <div style="font-size:12px;color:var(--text2);line-height:1.8;white-space:pre-line">${escHtml(info.text)}</div>`;
}

// ══════════════════════════════════════════════════════════
// ADDRESSING MODE VISUALIZER
// ══════════════════════════════════════════════════════════
const ADDR_MODE_CONTENT = {
  inmediato: {
    title: 'Modo Inmediato',
    color: '#3fb950',
    example: 'ADD R3, R1, #5',
    svg: `<svg viewBox="0 0 500 120" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:500px">
      <rect x="10" y="30" width="120" height="60" rx="6" fill="#0a1510" stroke="#3fb950" stroke-width="1.5"/>
      <text x="70" y="55" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#3fb950">INSTRUCCIÓN</text>
      <text x="70" y="73" text-anchor="middle" font-family="IBM Plex Mono" font-size="11" font-weight="bold" fill="#e6edf3">ADD R3, R1, #5</text>
      <rect x="170" y="40" width="70" height="40" rx="5" fill="#0a1510" stroke="#3fb950" stroke-width="2"/>
      <text x="205" y="58" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#3fb950">OPERANDO</text>
      <text x="205" y="73" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#3fb950">#5</text>
      <line x1="130" y1="60" x2="170" y2="60" stroke="#3fb950" stroke-width="2" marker-end="url(#a1)"/>
      <text x="300" y="50" font-family="IBM Plex Mono" font-size="10" fill="#8b949e">El valor 5 está</text>
      <text x="300" y="65" font-family="IBM Plex Mono" font-size="10" fill="#8b949e">dentro de la misma</text>
      <text x="300" y="80" font-family="IBM Plex Mono" font-size="10" fill="#3fb950">instrucción</text>
      <text x="300" y="95" font-family="IBM Plex Mono" font-size="9" fill="#484f58">0 accesos a memoria</text>
      <defs><marker id="a1" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#3fb950"/></marker></defs>
    </svg>`,
    desc: 'El operando es un valor constante incluido directamente en la instrucción. Es el modo más rápido: no requiere acceso a memoria ni a registros adicionales. Se indica con el prefijo # (ej: #5, #16). Ideal para constantes fijas, desplazamientos, y valores de inicialización.',
    accesos: 0
  },
  registro: {
    title: 'Modo Registro',
    color: '#58a6ff',
    example: 'ADD R3, R1, R2',
    svg: `<svg viewBox="0 0 500 130" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:500px">
      <rect x="10" y="10" width="130" height="50" rx="6" fill="#061519" stroke="#58a6ff" stroke-width="1.5"/>
      <text x="75" y="30" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#58a6ff">INSTRUCCIÓN</text>
      <text x="75" y="48" text-anchor="middle" font-family="IBM Plex Mono" font-size="10" font-weight="bold" fill="#e6edf3">ADD R3, R1, R2</text>
      <rect x="180" y="10" width="60" height="50" rx="5" fill="#061519" stroke="#ffa657" stroke-width="1.5"/>
      <text x="210" y="30" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#ffa657">R1</text>
      <text x="210" y="48" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#e6edf3">8</text>
      <rect x="260" y="10" width="60" height="50" rx="5" fill="#061519" stroke="#ffa657" stroke-width="1.5"/>
      <text x="290" y="30" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#ffa657">R2</text>
      <text x="290" y="48" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#e6edf3">5</text>
      <rect x="360" y="10" width="60" height="50" rx="5" fill="#0a1510" stroke="#3fb950" stroke-width="2"/>
      <text x="390" y="30" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#3fb950">R3 ←</text>
      <text x="390" y="48" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#3fb950">13</text>
      <line x1="140" y1="30" x2="180" y2="30" stroke="#58a6ff" stroke-width="1.5"/>
      <line x1="140" y1="40" x2="260" y2="40" stroke="#58a6ff" stroke-width="1.5"/>
      <line x1="320" y1="35" x2="360" y2="35" stroke="#3fb950" stroke-width="2" marker-end="url(#a2)"/>
      <text x="10" y="100" font-family="IBM Plex Mono" font-size="10" fill="#8b949e">Los operandos están en registros internos de la CPU.</text>
      <text x="10" y="115" font-family="IBM Plex Mono" font-size="9" fill="#58a6ff">0 accesos a memoria — más rápido que cualquier otro modo.</text>
      <defs><marker id="a2" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#3fb950"/></marker></defs>
    </svg>`,
    desc: 'Los operandos son registros de la CPU (R0-R7 en este simulador). Es el segundo modo más rápido: solo requiere leer del banco de registros interno. En RISC, la ALU SOLO puede operar en modo registro — primero hay que traer los datos de memoria con LOAD.',
    accesos: 0
  },
  directo: {
    title: 'Modo Directo (Absoluto)',
    color: '#ffa657',
    example: 'LOAD R1, a',
    svg: `<svg viewBox="0 0 560 140" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:560px">
      <rect x="10" y="40" width="120" height="50" rx="6" fill="#061519" stroke="#ffa657" stroke-width="1.5"/>
      <text x="70" y="60" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#ffa657">INSTRUCCIÓN</text>
      <text x="70" y="78" text-anchor="middle" font-family="IBM Plex Mono" font-size="10" font-weight="bold" fill="#e6edf3">LOAD R1, a</text>
      <text x="165" y="65" font-family="IBM Plex Mono" font-size="10" fill="#8b949e">dirección</text>
      <text x="165" y="80" font-family="IBM Plex Mono" font-size="12" font-weight="bold" fill="#ffa657">0x10</text>
      <rect x="270" y="10" width="80" height="110" rx="5" fill="#061519" stroke="#58a6ff" stroke-width="1.5"/>
      <text x="310" y="28" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#58a6ff">MEMORIA</text>
      <rect x="278" y="35" width="64" height="20" rx="3" fill="rgba(255,166,87,0.15)" stroke="#ffa657" stroke-width="1.5"/>
      <text x="280" y="48" font-family="IBM Plex Mono" font-size="8" fill="#ffa657">0x10</text>
      <text x="318" y="48" font-family="IBM Plex Mono" font-size="11" font-weight="bold" fill="#e6edf3">8</text>
      <rect x="278" y="60" width="64" height="18" rx="2" fill="none" stroke="#30363d" stroke-width="0.5"/>
      <text x="280" y="73" font-family="IBM Plex Mono" font-size="8" fill="#484f58">0x12</text>
      <text x="318" y="73" font-family="IBM Plex Mono" font-size="10" fill="#8b949e">5</text>
      <rect x="400" y="40" width="60" height="40" rx="5" fill="#0a1510" stroke="#3fb950" stroke-width="2"/>
      <text x="430" y="58" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#3fb950">R1 ←</text>
      <text x="430" y="73" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#3fb950">8</text>
      <line x1="130" y1="65" x2="160" y2="65" stroke="#ffa657" stroke-width="1.5" marker-end="url(#a3)"/>
      <line x1="215" y1="65" x2="270" y2="48" stroke="#ffa657" stroke-width="1.5" stroke-dasharray="4,2"/>
      <line x1="342" y1="48" x2="400" y2="58" stroke="#3fb950" stroke-width="1.5" marker-end="url(#a4)"/>
      <text x="10" y="130" font-family="IBM Plex Mono" font-size="9" fill="#ffa657">1 acceso a memoria — la instrucción contiene la dirección directamente.</text>
      <defs>
        <marker id="a3" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#ffa657"/></marker>
        <marker id="a4" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#3fb950"/></marker>
      </defs>
    </svg>`,
    desc: 'La instrucción contiene la dirección efectiva del operando directamente. Para leer el dato se necesita 1 acceso a memoria. Es el modo más común en RISC/CISC para LOAD/STORE. En este simulador, podés usar el nombre de la variable (a, b, c) o la dirección hexadecimal (0x10).',
    accesos: 1
  },
  indirecto: {
    title: 'Modo Indirecto por Registro',
    color: '#f78166',
    example: 'LOAD R2, (R1)',
    svg: `<svg viewBox="0 0 580 150" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:580px">
      <rect x="10" y="45" width="130" height="50" rx="6" fill="#061519" stroke="#f78166" stroke-width="1.5"/>
      <text x="75" y="63" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#f78166">INSTRUCCIÓN</text>
      <text x="75" y="81" text-anchor="middle" font-family="IBM Plex Mono" font-size="10" font-weight="bold" fill="#e6edf3">LOAD R2, (R1)</text>
      <rect x="175" y="45" width="60" height="50" rx="5" fill="#061519" stroke="#ffa657" stroke-width="1.5"/>
      <text x="205" y="63" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#ffa657">R1</text>
      <text x="205" y="83" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#ffa657">0x10</text>
      <rect x="300" y="10" width="80" height="130" rx="5" fill="#061519" stroke="#58a6ff" stroke-width="1.5"/>
      <text x="340" y="28" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#58a6ff">MEMORIA</text>
      <rect x="308" y="35" width="64" height="20" rx="3" fill="rgba(247,129,102,0.15)" stroke="#f78166" stroke-width="1.5"/>
      <text x="310" y="48" font-family="IBM Plex Mono" font-size="8" fill="#f78166">0x10 ←R1</text>
      <text x="348" y="48" font-family="IBM Plex Mono" font-size="11" font-weight="bold" fill="#e6edf3">8</text>
      <rect x="308" y="60" width="64" height="18" rx="2" fill="none" stroke="#30363d" stroke-width="0.5"/>
      <text x="310" y="73" font-family="IBM Plex Mono" font-size="8" fill="#484f58">0x12</text>
      <text x="348" y="73" font-family="IBM Plex Mono" font-size="10" fill="#8b949e">5</text>
      <rect x="440" y="45" width="60" height="40" rx="5" fill="#0a1510" stroke="#3fb950" stroke-width="2"/>
      <text x="470" y="63" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#3fb950">R2 ←</text>
      <text x="470" y="78" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#3fb950">8</text>
      <line x1="140" y1="70" x2="175" y2="70" stroke="#f78166" stroke-width="1.5"/>
      <line x1="235" y1="70" x2="300" y2="48" stroke="#f78166" stroke-width="1.5" stroke-dasharray="4,2" marker-end="url(#a5)"/>
      <line x1="372" y1="48" x2="440" y2="62" stroke="#3fb950" stroke-width="1.5" marker-end="url(#a6)"/>
      <text x="10" y="135" font-family="IBM Plex Mono" font-size="9" fill="#f78166">1 acceso a MEM — el registro R1 contiene la dirección efectiva.</text>
      <defs>
        <marker id="a5" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#f78166"/></marker>
        <marker id="a6" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#3fb950"/></marker>
      </defs>
    </svg>`,
    desc: 'Un registro contiene la dirección efectiva del operando (no el dato). La instrucción dice "(R1)" indicando "la dirección está en R1". Requiere 1 acceso a memoria. Muy útil para recorrer arrays cambiando el registro puntero. También llamado "registro indirecto" o "puntero".',
    accesos: 1
  },
  desplazamiento: {
    title: 'Modo Base + Desplazamiento',
    color: '#bc8cff',
    example: 'load R2, 2(R1)',
    svg: `<svg viewBox="0 0 580 160" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:580px">
      <rect x="10" y="50" width="130" height="50" rx="6" fill="#061519" stroke="#bc8cff" stroke-width="1.5"/>
      <text x="75" y="68" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#bc8cff">INSTRUCCIÓN</text>
      <text x="75" y="86" text-anchor="middle" font-family="IBM Plex Mono" font-size="10" font-weight="bold" fill="#e6edf3">load R2, 2(R1)</text>
      <rect x="165" y="40" width="55" height="40" rx="5" fill="#061519" stroke="#ffa657" stroke-width="1.5"/>
      <text x="192" y="56" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#ffa657">R1 (base)</text>
      <text x="192" y="72" text-anchor="middle" font-family="IBM Plex Mono" font-size="13" font-weight="bold" fill="#ffa657">16</text>
      <rect x="165" y="95" width="55" height="30" rx="5" fill="#061519" stroke="#bc8cff" stroke-width="1.5"/>
      <text x="192" y="110" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#bc8cff">offset</text>
      <text x="192" y="122" text-anchor="middle" font-family="IBM Plex Mono" font-size="12" font-weight="bold" fill="#bc8cff">+2</text>
      <text x="232" y="82" font-family="IBM Plex Mono" font-size="12" font-weight="bold" fill="#e6edf3">=</text>
      <rect x="248" y="65" width="55" height="30" rx="5" fill="rgba(188,140,255,0.12)" stroke="#bc8cff" stroke-width="2"/>
      <text x="275" y="80" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#bc8cff">dir. efect.</text>
      <text x="275" y="92" text-anchor="middle" font-family="IBM Plex Mono" font-size="12" font-weight="bold" fill="#bc8cff">18</text>
      <rect x="320" y="10" width="80" height="140" rx="5" fill="#061519" stroke="#58a6ff" stroke-width="1.5"/>
      <text x="360" y="28" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#58a6ff">MEMORIA</text>
      <rect x="328" y="35" width="64" height="18" rx="2" fill="none" stroke="#30363d" stroke-width="0.5"/>
      <text x="330" y="48" font-family="IBM Plex Mono" font-size="8" fill="#484f58">0x10</text>
      <text x="368" y="48" font-family="IBM Plex Mono" font-size="10" fill="#8b949e">8</text>
      <rect x="328" y="58" width="64" height="20" rx="3" fill="rgba(188,140,255,0.15)" stroke="#bc8cff" stroke-width="1.5"/>
      <text x="330" y="71" font-family="IBM Plex Mono" font-size="8" fill="#bc8cff">0x12 ← R1+2</text>
      <text x="374" y="71" font-family="IBM Plex Mono" font-size="11" font-weight="bold" fill="#e6edf3">5</text>
      <rect x="460" y="55" width="60" height="40" rx="5" fill="#0a1510" stroke="#3fb950" stroke-width="2"/>
      <text x="490" y="73" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#3fb950">R2 ←</text>
      <text x="490" y="88" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#3fb950">5</text>
      <line x1="303" y1="78" x2="320" y2="70" stroke="#bc8cff" stroke-width="1.5" stroke-dasharray="4,2" marker-end="url(#a7)"/>
      <line x1="392" y1="68" x2="460" y2="72" stroke="#3fb950" stroke-width="1.5" marker-end="url(#a8)"/>
      <text x="10" y="148" font-family="IBM Plex Mono" font-size="9" fill="#bc8cff">Dir. efectiva = R1 + 2 = 16 + 2 = 18 → MEM[18] = b = 5. Clave en 0CUNS.</text>
      <defs>
        <marker id="a7" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#bc8cff"/></marker>
        <marker id="a8" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#3fb950"/></marker>
      </defs>
    </svg>`,
    desc: 'La dirección efectiva = valor del registro base + desplazamiento fijo. En 0CUNS: load R2, 2(R1) → MEM[R1+2]. Ideal para acceder a campos de una estructura (struct) o elementos de un array con un índice fijo. El registro base es variable, el offset es constante.',
    accesos: 1
  },
  abs_ind: {
    title: 'Modo Absoluto Indirecto (2 accesos)',
    color: '#e3b341',
    example: 'LOAD R1, (0x20)',
    svg: `<svg viewBox="0 0 620 160" xmlns="http://www.w3.org/2000/svg" style="width:100%;max-width:620px">
      <rect x="10" y="50" width="135" height="50" rx="6" fill="#061519" stroke="#e3b341" stroke-width="1.5"/>
      <text x="77" y="68" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#e3b341">INSTRUCCIÓN</text>
      <text x="77" y="86" text-anchor="middle" font-family="IBM Plex Mono" font-size="10" font-weight="bold" fill="#e6edf3">LOAD R1, (0x20)</text>
      <rect x="170" y="10" width="80" height="140" rx="5" fill="#061519" stroke="#e3b341" stroke-width="1.5"/>
      <text x="210" y="28" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#e3b341">MEM 1ª lectura</text>
      <rect x="178" y="35" width="64" height="22" rx="3" fill="rgba(227,179,65,0.12)" stroke="#e3b341" stroke-width="1.5"/>
      <text x="180" y="48" font-family="IBM Plex Mono" font-size="8" fill="#e3b341">0x20</text>
      <text x="218" y="48" font-family="IBM Plex Mono" font-size="11" font-weight="bold" fill="#e6edf3">0x10</text>
      <text x="178" y="72" font-family="IBM Plex Mono" font-size="8" fill="#484f58">0x22</text>
      <text x="218" y="72" font-family="IBM Plex Mono" font-size="10" fill="#484f58">...</text>
      <text x="200" y="96" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#484f58">MEM[0x20]=0x10</text>
      <text x="200" y="108" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#e3b341">(puntero)</text>
      <rect x="310" y="10" width="80" height="140" rx="5" fill="#061519" stroke="#58a6ff" stroke-width="1.5"/>
      <text x="350" y="28" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#58a6ff">MEM 2ª lectura</text>
      <rect x="318" y="35" width="64" height="22" rx="3" fill="rgba(88,166,255,0.12)" stroke="#58a6ff" stroke-width="1.5"/>
      <text x="320" y="48" font-family="IBM Plex Mono" font-size="8" fill="#58a6ff">0x10</text>
      <text x="358" y="48" font-family="IBM Plex Mono" font-size="11" font-weight="bold" fill="#e6edf3">8</text>
      <rect x="460" y="50" width="60" height="40" rx="5" fill="#0a1510" stroke="#3fb950" stroke-width="2"/>
      <text x="490" y="68" text-anchor="middle" font-family="IBM Plex Mono" font-size="8" fill="#3fb950">R1 ←</text>
      <text x="490" y="83" text-anchor="middle" font-family="IBM Plex Mono" font-size="14" font-weight="bold" fill="#3fb950">8</text>
      <line x1="145" y1="75" x2="170" y2="50" stroke="#e3b341" stroke-width="1.5" marker-end="url(#a9)"/>
      <line x1="250" y1="48" x2="310" y2="48" stroke="#e3b341" stroke-width="1.5" marker-end="url(#a10)"/>
      <line x1="382" y1="48" x2="460" y2="68" stroke="#3fb950" stroke-width="1.5" marker-end="url(#a11)"/>
      <text x="163" y="108" text-anchor="middle" font-family="IBM Plex Mono" font-size="9" fill="#e3b341">①</text>
      <text x="280" y="44" font-family="IBM Plex Mono" font-size="9" fill="#e3b341">②</text>
      <text x="10" y="148" font-family="IBM Plex Mono" font-size="9" fill="#e3b341">2 accesos a memoria: primero lee la dirección (puntero), luego lee el dato.</text>
      <defs>
        <marker id="a9" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#e3b341"/></marker>
        <marker id="a10" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#e3b341"/></marker>
        <marker id="a11" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3z" fill="#3fb950"/></marker>
      </defs>
    </svg>`,
    desc: 'Requiere DOS accesos a memoria. Primero lee la dirección del dato (el puntero) de memoria; luego usa esa dirección para leer el dato real. Equivale a los punteros de C: *ptr. Es el modo más lento, pero permite máxima indirección — el puntero puede cambiar en tiempo de ejecución.',
    accesos: 2
  }
};

function showAddrMode(mode) {
  const info = ADDR_MODE_CONTENT[mode];
  const viz = document.getElementById('addrmode-viz');
  if (!info || !viz) return;
  viz.dataset.modeShown = mode;
  const accColor = info.accesos === 0 ? 'var(--green)' : info.accesos === 1 ? 'var(--cyan)' : 'var(--orange)';
  viz.innerHTML = `
    <div style="width:100%">
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px">
        <div style="font-size:13px;font-weight:700;color:${info.color}">${escHtml(info.title)}</div>
        <div style="font-family:var(--mono);font-size:10px;padding:2px 10px;border-radius:10px;background:${accColor}18;border:1px solid ${accColor}44;color:${accColor}">
          ${info.accesos} acceso${info.accesos!==1?'s':''} a memoria
        </div>
        <code style="font-family:var(--mono);font-size:11px;padding:2px 10px;border-radius:4px;background:rgba(88,166,255,0.08);border:1px solid rgba(88,166,255,0.2);color:var(--cyan)">${escHtml(info.example)}</code>
      </div>
      <div style="margin-bottom:14px">${info.svg}</div>
      <div style="font-size:12px;color:var(--text2);line-height:1.7;padding:10px 14px;background:var(--bg2);border:1px solid var(--border);border-radius:6px">${escHtml(info.desc)}</div>
    </div>`;
}


// Init CPU visual mem display
setTimeout(() => { updateSVGMem(); updateSVGRegs(); }, 200);

// ══════════════════════════════════════════════════════════
// INIT — runs after all modules are loaded
// ══════════════════════════════════════════════════════════
resetAll();
buildRefChips();
buildPresetsDropdown();
newChallenge();
document.body.className = 'arch-risc';
renderOpsTable();
