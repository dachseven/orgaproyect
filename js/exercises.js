// ══════════════════════════════════════════════════════════
// CHALLENGE SYSTEM
// ══════════════════════════════════════════════════════════
// Detect arch type for challenges
function getChallengesForArch(arch) {
  const def = ARCH_DEFS[arch];
  if (def.stackBased) return CHALLENGES_STACK;
  if (def.accumulator) return CHALLENGES_ACC;
  if (def.ocuns) return CHALLENGES_OCUNS;
  return CHALLENGES; // default RISC/CISC/addr1_5/addr2/addr3
}

const CHALLENGES_STACK = {
  easy: [
    { expr:'a + b', lhs:'resultado',
      desc:'Empujá a y b a la pila, sumalos, sacá en c. Sin operandos en ALU.',
      steps:[
        { instr:'PUSH a', hint:'empuja MEM[a]', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH a: empuja ${readMem(vars.a)} a la pila. TOS=${readMem(vars.a)}.` },
        { instr:'PUSH b', hint:'empuja MEM[b]', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH b: empuja ${readMem(vars.b)}. Pila: [a=${readMem(vars.a)}, b=${readMem(vars.b)}].` },
        { instr:'ADD', hint:'suma TOS y TOS-1', check:r=>r.ok&&r.msg?.includes('ADD'), explain:ctx=>`ADD: saca a y b, suma, empuja resultado.` },
        { instr:'POP c', hint:'saca TOS y guarda en c', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`POP c: extrae resultado y guarda en MEM[c].` },
      ], result:()=>readMem(vars.a)+readMem(vars.b)
    },
    { expr:'a - b', lhs:'resultado',
      desc:'Pila: empujá a, empujá b, restá (TOS-1 - TOS = a-b), sacá en c.',
      steps:[
        { instr:'PUSH a', hint:'empuja a', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH a: a=${readMem(vars.a)} a la pila.` },
        { instr:'PUSH b', hint:'empuja b', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH b: b=${readMem(vars.b)} a la pila.` },
        { instr:'SUB', hint:'TOS-1 - TOS = a - b', check:r=>r.ok&&r.msg?.includes('SUB'), explain:ctx=>`SUB: a - b.` },
        { instr:'POP c', hint:'guarda en c', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`POP c: resultado guardado.` },
      ], result:()=>(readMem(vars.a)-readMem(vars.b)+65536)&0xFFFF
    },
  ],
  med: [
    { expr:'(a + b) * d', lhs:'resultado',
      desc:'Pila: a+b, luego multiplicá por d.',
      steps:[
        { instr:'PUSH a', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH a` },
        { instr:'PUSH b', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH b` },
        { instr:'ADD', hint:'a + b', check:r=>r.ok&&r.msg?.includes('ADD'), explain:ctx=>`ADD: a+b` },
        { instr:'PUSH d', hint:'empujá d', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH d` },
        { instr:'MUL', hint:'(a+b) * d', check:r=>r.ok&&r.msg?.includes('MUL'), explain:ctx=>`MUL: (a+b)*d` },
        { instr:'POP c', hint:'', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`POP c: resultado` },
      ], result:()=>(readMem(vars.a)+readMem(vars.b))*readMem(vars.d)&0xFFFF
    },
  ],
  hard: [
    { expr:'(a + b)²', lhs:'cuadrado',
      desc:'Calculá a+b, luego usá DUP para no hacer PUSH dos veces, y multiplicá.',
      steps:[
        { instr:'PUSH a', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH a` },
        { instr:'PUSH b', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:ctx=>`PUSH b` },
        { instr:'ADD', hint:'a+b', check:r=>r.ok&&r.msg?.includes('ADD'), explain:ctx=>`ADD: a+b` },
        { instr:'DUP', hint:'duplica TOS para multiplicar', check:r=>r.ok&&r.msg?.includes('DUP'), explain:ctx=>`DUP: duplica TOS para poder multiplicar sin hacer PUSH de nuevo.` },
        { instr:'MUL', hint:'(a+b)²', check:r=>r.ok&&r.msg?.includes('MUL'), explain:ctx=>`MUL: (a+b)*(a+b) = (a+b)²` },
        { instr:'POP c', hint:'', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`POP c` },
      ], result:()=>((readMem(vars.a)+readMem(vars.b))**2)&0xFFFF
    },
  ],
};

const CHALLENGES_ACC = {
  easy: [
    { expr:'a + b', lhs:'resultado',
      desc:'1-dir: LOAD a en ACC, ADD b, STORE en c. El ACC es el destino implícito.',
      steps:[
        { instr:'LOAD a', hint:'ACC = MEM[a]', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.a)), explain:ctx=>`LOAD a: ACC = ${readMem(vars.a)}` },
        { instr:'ADD b', hint:'ACC = ACC + MEM[b]', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:ctx=>`ADD b: ACC = ACC + ${readMem(vars.b)}` },
        { instr:'STORE c', hint:'MEM[c] = ACC', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`STORE c: guarda ACC en c` },
      ], result:()=>readMem(vars.a)+readMem(vars.b)
    },
    { expr:'a - b', lhs:'resultado',
      desc:'1-dir: cargá a, restá b, guardá en c.',
      steps:[
        { instr:'LOAD a', hint:'ACC = a', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.a)), explain:ctx=>`ACC = a = ${readMem(vars.a)}` },
        { instr:'SUB b', hint:'ACC = ACC - b', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:ctx=>`ACC = a - b` },
        { instr:'STORE c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`STORE c` },
      ], result:()=>(readMem(vars.a)-readMem(vars.b)+65536)&0xFFFF
    },
  ],
  med: [
    { expr:'(a + b) * d', lhs:'resultado',
      desc:'1-dir: load a, add b, mul d, store c.',
      steps:[
        { instr:'LOAD a', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.a)), explain:ctx=>`ACC = a` },
        { instr:'ADD b', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:ctx=>`ACC = a+b` },
        { instr:'MUL d', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:ctx=>`ACC = (a+b)*d` },
        { instr:'STORE c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`c = (a+b)*d` },
      ], result:()=>(readMem(vars.a)+readMem(vars.b))*readMem(vars.d)&0xFFFF
    },
  ],
  hard: [
    { expr:'a * b / 2', lhs:'resultado',
      desc:'1-dir: multiplicá a*b luego SHR #1 para dividir por 2.',
      steps:[
        { instr:'LOAD a', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.a)), explain:ctx=>`ACC = a` },
        { instr:'MUL b', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:ctx=>`ACC = a*b` },
        { instr:'SHR #1', hint:'divide por 2 con shift right', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:ctx=>`ACC = (a*b)/2` },
        { instr:'STORE c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`c = resultado` },
      ], result:()=>Math.floor(readMem(vars.a)*readMem(vars.b)/2)
    },
  ],
};

const CHALLENGES_OCUNS = {
  easy: [
    { expr:'a + b (0CUNS)', lhs:'resultado',
      desc:'0CUNS: lda para cargar dirección, load para leer memoria, add, store.',
      steps:[
        { instr:'lda R1, 16', hint:'carga dirección base (0x10)', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===16), explain:ctx=>`lda R1,16: R1 = 16 (dirección base de las variables)` },
        { instr:'load R2, 0(R1)', hint:'carga MEM[R1+0] = a', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`load R2: R2 = MEM[16] = a = ${readMem(vars.a)}` },
        { instr:'load R3, 2(R1)', hint:'carga MEM[R1+2] = b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`load R3: R3 = MEM[18] = b = ${readMem(vars.b)}` },
        { instr:'add R4, R2, R3', hint:'R4 = R2 + R3', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`add: R4 = a + b` },
        { instr:'store R4, 4(R1)', hint:'MEM[R1+4] = c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`store: c = resultado` },
      ], result:()=>readMem(vars.a)+readMem(vars.b)
    },
  ],
  med: [
    { expr:'inc R2 luego guardar', lhs:'a_inc',
      desc:'0CUNS: cargá a, incrementalo con inc, guardá en c.',
      steps:[
        { instr:'lda R1, 16', hint:'base', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===16), explain:ctx=>`base = 16` },
        { instr:'load R2, 0(R1)', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`R2 = a` },
        { instr:'inc R2', hint:'R2++', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`inc R2: R2 = a + 1` },
        { instr:'store R2, 4(R1)', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`c = a + 1` },
      ], result:()=>readMem(vars.a)+1
    },
  ],
  hard: [
    { expr:'a XOR b (0CUNS)', lhs:'resultado',
      desc:'0CUNS: usa xor para operar bit a bit.',
      steps:[
        { instr:'lda R1, 16', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:ctx=>`base` },
        { instr:'load R2, 0(R1)', hint:'a', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`R2=a` },
        { instr:'load R3, 2(R1)', hint:'b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`R3=b` },
        { instr:'xor R4, R2, R3', hint:'R4 = a XOR b', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`xor: R4 = ${readMem(vars.a)}^${readMem(vars.b)}` },
        { instr:'store R4, 4(R1)', hint:'c = resultado', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`c = a XOR b` },
      ], result:()=>readMem(vars.a)^readMem(vars.b)
    },
  ],
};

const CHALLENGES = {
  easy: [
    {
      expr: 'a + b', lhs: 'resultado',
      desc: 'Cargá a y b en registros, sumalos, y guardá en c.',
      steps: [
        { instr: 'LOAD R1, a', hint:'carga MEM[a] en R1', check: r => r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain: ctx=>`LOAD R1, a → R1 = MEM[a] = ${readMem(vars.a)}. Modo directo: el operando está en memoria en la dirección de la variable a.` },
        { instr: 'LOAD R2, b', hint:'carga MEM[b] en R2', check: r => r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain: ctx=>`LOAD R2, b → R2 = MEM[b] = ${readMem(vars.b)}. Ahora R1=${regs.R1}, R2=${regs.R2}.` },
        { instr: 'ADD R3, R1, R2', hint:'suma R1 y R2 en R3', check: r => r.regWrites?.some(w=>w.reg==='R3'&&w.val===(regs.R1+regs.R2)&0xFFFF), explain: ctx=>`ADD R3, R1, R2 → R3 = R1 + R2 = ${regs.R1} + ${regs.R2} = ${(regs.R1+regs.R2)&0xFFFF}. Operación aritmética entre registros.` },
        { instr: 'STORE R3, c', hint:'guarda R3 en MEM[c]', check: r => r.memWrites?.some(w=>w.addr===vars.c&&w.val===regs.R3), explain: ctx=>`STORE R3, c → MEM[c] = R3 = ${regs.R3}. La variable c ahora tiene el resultado.` },
      ],
      result: () => readMem(vars.a) + readMem(vars.b)
    },
    {
      expr: 'a - b', lhs: 'resultado',
      desc: 'Cargá a y b, restalos y guardá en c.',
      steps: [
        { instr:'LOAD R1, a', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:ctx=>`R1 = a = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'carga b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:ctx=>`R2 = b = ${readMem(vars.b)}` },
        { instr:'SUB R3, R1, R2', hint:'resta', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`R3 = R1 - R2 = ${regs.R1} - ${regs.R2} = ${(regs.R1-regs.R2+65536)&0xFFFF}` },
        { instr:'STORE R3, c', hint:'guarda', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R3}` },
      ],
      result: () => Math.max(0, readMem(vars.a) - readMem(vars.b))
    },
    {
      expr: 'a * 2', lhs: 'doble_a',
      desc: 'Doblar el valor de a usando SHL (shift left 1 = ×2). Guardá en c.',
      steps: [
        { instr:'LOAD R1, a', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:ctx=>`R1 = a = ${readMem(vars.a)}` },
        { instr:'SHL R2, R1, #1', hint:'shift left 1 = ×2', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`SHL R2, R1, #1 → R2 = R1 << 1 = ${regs.R1}×2 = ${regs.R1<<1}. Shift left 1 bit equivale a multiplicar por 2.` },
        { instr:'STORE R2, c', hint:'guarda resultado', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R2}` },
      ],
      result: () => readMem(vars.a) * 2
    },
  ],
  med: [
    {
      expr: 'a * (b + b)', lhs: 'resultado',
      desc: 'Primero calculá b+b (=2b), luego multiplicá por a. Guardá en c.',
      steps: [
        { instr:'LOAD R1, a', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:ctx=>`R1 = a = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'carga b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:ctx=>`R2 = b = ${readMem(vars.b)}` },
        { instr:'ADD R3, R2, R2', hint:'b+b = 2b', check:r=>r.regWrites?.some(w=>w.reg==='R3'&&w.val===regs.R2*2), explain:ctx=>`R3 = R2 + R2 = ${regs.R2} + ${regs.R2} = ${regs.R2*2}. Esta es la parte (b+b).` },
        { instr:'MUL R4, R1, R3', hint:'a × 2b', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`R4 = R1 × R3 = ${regs.R1} × ${regs.R3} = ${(regs.R1*regs.R3)&0xFFFF}. Resultado final de a×(b+b).` },
        { instr:'STORE R4, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R4}` },
      ],
      result: () => readMem(vars.a) * (readMem(vars.b)*2)
    },
    {
      expr: '(a + b) * (a - b)', lhs: 'diferencia_cuadrada',
      desc: 'Calculá (a+b) y (a-b) por separado, luego multiplicá. Es la diferencia de cuadrados: a²-b².',
      steps: [
        { instr:'LOAD R1, a', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:ctx=>`R1 = a = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'carga b', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`R2 = b = ${readMem(vars.b)}` },
        { instr:'ADD R3, R1, R2', hint:'(a+b)', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`R3 = a+b = ${regs.R1}+${regs.R2} = ${regs.R1+regs.R2}` },
        { instr:'SUB R4, R1, R2', hint:'(a-b)', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`R4 = a-b = ${regs.R1}-${regs.R2} = ${(regs.R1-regs.R2+65536)&0xFFFF}` },
        { instr:'MUL R5, R3, R4', hint:'(a+b)×(a-b)', check:r=>r.regWrites?.some(w=>w.reg==='R5'), explain:ctx=>`R5 = R3×R4 = ${regs.R3}×${regs.R4} = ${(regs.R3*regs.R4)&0xFFFF}. Matemáticamente: a²-b² = ${readMem(vars.a)**2 - readMem(vars.b)**2}` },
        { instr:'STORE R5, c', hint:'guarda', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R5}` },
      ],
      result: () => (readMem(vars.a)+readMem(vars.b))*(Math.max(0,readMem(vars.a)-readMem(vars.b)))
    },
    {
      expr: 'a + b + c_prev', lhs:'suma3',
      desc:'Sumá los valores de las tres variables a, b y d (d es la tercera variable).',
      steps: [
        { instr:'LOAD R1, a', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:ctx=>`R1 = a = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'carga b', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`R2 = b = ${readMem(vars.b)}` },
        { instr:'LOAD R3, d', hint:'carga d', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`R3 = d = ${readMem(vars.d)}` },
        { instr:'ADD R4, R1, R2', hint:'a+b', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`R4 = a+b = ${regs.R1+regs.R2}` },
        { instr:'ADD R4, R4, R3', hint:'(a+b)+d', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`R4 = R4+d = ${regs.R4}+${regs.R3} = ${regs.R4+regs.R3}` },
        { instr:'STORE R4, c', hint:'guarda', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R4}` },
      ],
      result: () => readMem(vars.a)+readMem(vars.b)+readMem(vars.d)
    },
  ],
  hard: [
    {
      expr: 'a² + 2ab + b²', lhs: '(a+b)²',
      desc: '(a+b)² = a² + 2ab + b². Calculá primero a+b, luego elevá al cuadrado multiplicando por sí mismo.',
      steps: [
        { instr:'LOAD R1, a', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:ctx=>`R1 = a = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`R2 = b = ${readMem(vars.b)}` },
        { instr:'ADD R3, R1, R2', hint:'R3 = a+b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`R3 = a+b = ${regs.R1}+${regs.R2} = ${regs.R1+regs.R2}` },
        { instr:'MUL R4, R3, R3', hint:'R4 = (a+b)²', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`R4 = R3×R3 = (a+b)² = ${regs.R3}² = ${regs.R3*regs.R3}. ¡Equivale a a²+2ab+b²!` },
        { instr:'STORE R4, c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R4}` },
      ],
      result: () => (readMem(vars.a)+readMem(vars.b))**2
    },
    {
      expr: '(a AND b) OR (a XOR b)', lhs: 'bits_result',
      desc: 'Operaciones a nivel de bits. AND, OR y XOR trabajan bit a bit sobre los valores.',
      steps: [
        { instr:'LOAD R1, a', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:ctx=>`R1 = a = ${readMem(vars.a)} = ${readMem(vars.a).toString(2).padStart(8,'0')}₂` },
        { instr:'LOAD R2, b', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`R2 = b = ${readMem(vars.b)} = ${readMem(vars.b).toString(2).padStart(8,'0')}₂` },
        { instr:'AND R3, R1, R2', hint:'a AND b bit a bit', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`R3 = R1 AND R2 = ${regs.R1}&${regs.R2} = ${regs.R1&regs.R2}. Solo 1 donde ambos son 1.` },
        { instr:'XOR R4, R1, R2', hint:'a XOR b bit a bit', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`R4 = R1 XOR R2 = ${regs.R1}^${regs.R2} = ${regs.R1^regs.R2}. 1 donde son diferentes.` },
        { instr:'OR R5, R3, R4', hint:'(AND) OR (XOR)', check:r=>r.regWrites?.some(w=>w.reg==='R5'), explain:ctx=>`R5 = R3 OR R4 = ${regs.R3}|${regs.R4} = ${regs.R3|regs.R4}` },
        { instr:'STORE R5, c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R5}` },
      ],
      result: () => (readMem(vars.a)&readMem(vars.b)) | (readMem(vars.a)^readMem(vars.b))
    },
    {
      expr: 'a * b / 2', lhs: 'mitad_producto',
      desc: 'Multiplicá a×b, luego dividí por 2 usando SHR (shift right 1 = ÷2).',
      steps: [
        { instr:'LOAD R1, a', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:ctx=>`R1 = a = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:ctx=>`R2 = b = ${readMem(vars.b)}` },
        { instr:'MUL R3, R1, R2', hint:'a×b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:ctx=>`R3 = a×b = ${regs.R1}×${regs.R2} = ${(regs.R1*regs.R2)&0xFFFF}` },
        { instr:'SHR R4, R3, #1', hint:'÷2 con shift right', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:ctx=>`SHR R4, R3, #1 → R4 = R3 >> 1 = ${regs.R3}÷2 = ${regs.R3>>1}. Shift right 1 = división entera por 2.` },
        { instr:'STORE R4, c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:ctx=>`MEM[c] = ${regs.R4}` },
      ],
      result: () => Math.floor(readMem(vars.a)*readMem(vars.b)/2)
    },
  ]
};

function newChallenge() {
  const diff = document.getElementById('diff-sel').value;
  const challengeSet = getChallengesForArch(currentArch);
  const pool = challengeSet[diff] || CHALLENGES[diff];
  currentChallenge = pool[Math.floor(Math.random()*pool.length)];
  currentStepIdx = 0;
  // Reset registers for fresh start
  regs = { R0:0, R1:0, R2:0, R3:0, R4:0, R5:0, R6:0, R7:0 };
  modifiedRegs.clear(); highlightedRegs.clear();
  renderRegs();

  const diffLabel = {easy:'FÁCIL',med:'MEDIO',hard:'DIFÍCIL'}[diff];
  const diffCls = {easy:'easy',med:'med',hard:'hard'}[diff];
  document.getElementById('ch-badge').textContent = diffLabel;
  document.getElementById('ch-badge').className = `challenge-badge ${diffCls}`;
  document.getElementById('expr-body').textContent = currentChallenge.expr;
  document.getElementById('expr-lhs').textContent = currentChallenge.lhs;
  document.getElementById('expr-val').textContent = currentChallenge.result();
  const archPrefix = ARCH_DEFS[currentArch]?.name ? `[${ARCH_DEFS[currentArch].name}] ` : '';
  document.getElementById('ch-desc').textContent = currentChallenge.desc;
  document.getElementById('completion-card').classList.remove('show');
  updateProgressBar();
  renderSteps();
}

function updateProgressBar() {
  if (!currentChallenge) return;
  const pct = (currentStepIdx / currentChallenge.steps.length) * 100;
  document.getElementById('prog-bar').style.width = pct+'%';
}

function renderSteps() {
  const list = document.getElementById('step-list');
  if (!currentChallenge) return;
  list.innerHTML = currentChallenge.steps.map((s, i) => {
    const state = i < currentStepIdx ? 'done' : i === currentStepIdx ? 'active' : 'locked';
    return `<div class="step-card ${state}" id="step-card-${i}">
      <div class="step-num">${i < currentStepIdx ? '✓' : i+1}</div>
      <div class="step-content">
        <div class="step-instr">${s.instr} ${s.hint?`<span class="hint">; ${s.hint}</span>`:''}</div>
        <div class="step-explain" id="step-exp-${i}"></div>
        ${state==='active' ? `
          <div class="step-input-row">
            <input class="code-input" id="step-inp-${i}" placeholder="Escribí: ${s.instr}" autocomplete="off" spellcheck="false"
              onkeydown="if(event.key==='Enter')checkStep(${i})">
            <button class="btn btn-green btn-sm" onclick="checkStep(${i})">✓</button>
          </div>
          <div class="err-hint" id="step-err-${i}"></div>
        ` : ''}
        <div class="step-feedback" id="step-fb-${i}"></div>
      </div>
    </div>`;
  }).join('');

  // Focus current input
  setTimeout(() => {
    const inp = document.getElementById(`step-inp-${currentStepIdx}`);
    if (inp) inp.focus();
  }, 50);
}

function checkStep(idx) {
  if (!currentChallenge || idx !== currentStepIdx) return;
  const inp = document.getElementById(`step-inp-${idx}`);
  if (!inp) return;
  const raw = inp.value.trim();
  if (!raw) return;

  // Execute the instruction
  const r = executeInstruction(raw);

  if (!r.ok) {
    inp.classList.add('err-inp');
    const err = document.getElementById(`step-err-${idx}`);
    err.textContent = r.err;
    err.classList.add('show');
    setTimeout(() => { inp.classList.remove('err-inp'); }, 500);
    return;
  }

  const step = currentChallenge.steps[idx];
  const correct = step.check(r);

  // Apply side effects regardless
  r.regWrites?.forEach(w => {
    regs[w.reg] = w.val;
    modifiedRegs.add(w.reg);
    highlightedRegs.add(w.reg);
  });
  r.memWrites?.forEach(w => {
    writeMem(w.addr, w.val);
    modifiedMem.add(w.addr);
    highlightedMem.add(w.addr);
  });
  renderRegs(); renderMemGrid(); renderVarBindings();

  if (correct) {
    inp.classList.add('ok-inp');
    const fb = document.getElementById(`step-fb-${idx}`);
    fb.className = 'step-feedback show ok';
    fb.innerHTML = `✓ Correcto! <span class="explain-text">${step.explain()}</span>`;

    currentStepIdx++;
    updateProgressBar();

    if (currentStepIdx >= currentChallenge.steps.length) {
      // Completed!
      solvedCount++;
      document.getElementById('solved-count').textContent = solvedCount;
      document.getElementById('completion-card').classList.add('show');
      document.getElementById('completion-sub').textContent =
        `Calculaste ${currentChallenge.expr} = ${currentChallenge.result()} usando ${currentChallenge.steps.length} instrucciones de ensamblador.`;
      setTimeout(renderSteps, 600);
    } else {
      setTimeout(renderSteps, 400);
    }
  } else {
    inp.classList.add('err-inp');
    const err = document.getElementById(`step-err-${idx}`);

    // Smart hint
    let hint = `La instrucción ejecutó (${r.msg}) pero no produce el resultado esperado.`;
    if (r.regWrites?.length > 0) {
      const w = r.regWrites[0];
      hint += ` Chequeá el registro de destino (necesitás ${step.instr.split(' ')[1]?.replace(',','')}).`;
    }
    err.textContent = hint;
    err.classList.add('show');
    setTimeout(() => { inp.classList.remove('err-inp'); }, 500);
  }
}

function showHint() {
  if (!currentChallenge) return;
  const step = currentChallenge.steps[currentStepIdx];
  if (!step) return;
  const inp = document.getElementById(`step-inp-${currentStepIdx}`);
  if (inp) {
    inp.value = step.instr;
    inp.focus();
    inp.classList.add('ok-inp');
    setTimeout(() => inp.classList.remove('ok-inp'), 1000);
  }
}

// ══════════════════════════════════════════════════════════
// SANDBOX
// ══════════════════════════════════════════════════════════

