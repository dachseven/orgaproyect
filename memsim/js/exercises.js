// ══════════════════════════════════════════════════════════
// CHALLENGE SYSTEM
// ══════════════════════════════════════════════════════════
// Detect arch type for challenges
function getChallengesForArch(arch) {
  const def = ARCH_DEFS[arch];
  if (def.stackBased) return CHALLENGES_STACK;
  if (def.accumulator) return CHALLENGES_ACC;
  if (def.ocuns) return CHALLENGES_OCUNS;
  if (arch === 'addr1_5') return CHALLENGES_1_5ADDR;
  if (arch === 'addr2') return CHALLENGES_2ADDR;
  return CHALLENGES; // default RISC/CISC/addr3
}

const CHALLENGES_1_5ADDR = {
  easy: [
    { expr:'a + b', lhs:'resultado',
      desc:'1.5-dir: cargá a en R1, sumá b directo de memoria (R1 = R1 + b), guardá en c.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = MEM[a]', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`LOAD R1, a → R1 = ${readMem(vars.a)}` },
        { instr:'ADD R1, b', hint:'R1 = R1 + MEM[b]', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`ADD R1, b → R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'MEM[c] = R1', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`STORE R1, c → MEM[c] = ${regs.R1}` },
      ], result:()=>readMem(vars.a)+readMem(vars.b)
    },
    { expr:'a - b', lhs:'resultado',
      desc:'1.5-dir: cargá a en R1, restá b directo de memoria, guardá en c.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = MEM[a]', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = ${readMem(vars.a)}` },
        { instr:'SUB R1, b', hint:'R1 = R1 - MEM[b]', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'MEM[c] = R1', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>(readMem(vars.a)-readMem(vars.b)+65536)&0xFFFF
    },
  ],
  med: [
    { expr:'(a + b) * d', lhs:'resultado',
      desc:'1.5-dir: R1 = a + b, luego multiplicá por d directo de memoria.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'ADD R1, b', hint:'R1 = a + b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a + b` },
        { instr:'MUL R1, d', hint:'R1 = R1 * d', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = (a + b) * d` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((readMem(vars.a)+readMem(vars.b))*readMem(vars.d))&0xFFFF
    },
    { expr:'(a + 5) * (b - d)', lhs:'resultado',
      desc:'1.5-dir: calculá (a + 5) en R1 y (b - d) en R2, luego multiplicá R1 *= R2.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = ${readMem(vars.a)}` },
        { instr:'ADD R1, #5', hint:'R1 = a + 5', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a + 5 = ${regs.R1}` },
        { instr:'LOAD R2, b', hint:'R2 = b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:()=>`R2 = ${readMem(vars.b)}` },
        { instr:'SUB R2, d', hint:'R2 = b - d', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = b - d = ${regs.R2}` },
        { instr:'MUL R1, R2', hint:'R1 = R1 * R2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = (a+5)*(b-d) = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((readMem(vars.a)+5)*((readMem(vars.b)-readMem(vars.d)+65536)&0xFFFF))&0xFFFF
    },
    { expr:'a * b - d / 2', lhs:'resultado',
      desc:'1.5-dir: calculá a*b en R1 y d/2 en R2, luego restá R1 -= R2.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'MUL R1, b', hint:'R1 = a * b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a*b = ${regs.R1}` },
        { instr:'LOAD R2, d', hint:'R2 = d', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.d)), explain:()=>`R2 = d` },
        { instr:'DIV R2, #2', hint:'R2 = d / 2', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = d/2 = ${regs.R2}` },
        { instr:'SUB R1, R2', hint:'R1 = R1 - R2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a*b - d/2 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((readMem(vars.a)*readMem(vars.b) - Math.floor(readMem(vars.d)/2) + 65536)&0xFFFF)
    },
  ],
  hard: [
    { expr:'a * b / 2', lhs:'resultado',
      desc:'1.5-dir: calculá a * b y dividí por 2 usando SHR R1, #1.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'MUL R1, b', hint:'R1 = a * b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a * b` },
        { instr:'SHR R1, #1', hint:'divide por 2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = (a * b) / 2` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>Math.floor(readMem(vars.a)*readMem(vars.b)/2)
    },
    { expr:'(a + b * d - 5) * 2', lhs:'ecuacion',
      desc:'1.5-dir: respetá la precedencia (b*d primero), sumá a, restá 5 y multiplicá por 2.',
      steps:[
        { instr:'LOAD R1, b', hint:'R1 = b', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.b)), explain:()=>`R1 = b` },
        { instr:'MUL R1, d', hint:'R1 = b * d', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = b*d = ${regs.R1}` },
        { instr:'ADD R1, a', hint:'R1 = a + b*d', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a + b*d = ${regs.R1}` },
        { instr:'SUB R1, #5', hint:'R1 = R1 - 5', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'MUL R1, #2', hint:'R1 = R1 * 2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((((readMem(vars.a)+readMem(vars.b)*readMem(vars.d)-5+65536)&0xFFFF)*2)&0xFFFF)
    },
    { expr:'a³', lhs:'cubo',
      desc:'1.5-dir: elevá a al cubo multiplicando a × a × a.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'MUL R1, a', hint:'R1 = a²', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a² = ${regs.R1}` },
        { instr:'MUL R1, a', hint:'R1 = a³', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a³ = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>(readMem(vars.a)**3)&0xFFFF
    },
  ],
};

const CHALLENGES_2ADDR = {
  easy: [
    { expr:'a + b', lhs:'resultado',
      desc:'2-dir: cargá a en R1 y b en R2, sumá (R1 = R1 + R2), guardá en c.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = MEM[a]', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'R2 = MEM[b]', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:()=>`R2 = ${readMem(vars.b)}` },
        { instr:'ADD R1, R2', hint:'R1 = R1 + R2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = R1 + R2 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'MEM[c] = R1', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>readMem(vars.a)+readMem(vars.b)
    },
    { expr:'a - b', lhs:'resultado',
      desc:'2-dir: cargá a y b en registros, restá (R1 = R1 - R2), guardá en c.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = ${readMem(vars.a)}` },
        { instr:'LOAD R2, b', hint:'R2 = b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:()=>`R2 = ${readMem(vars.b)}` },
        { instr:'SUB R1, R2', hint:'R1 = R1 - R2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'MEM[c] = R1', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>(readMem(vars.a)-readMem(vars.b)+65536)&0xFFFF
    },
  ],
  med: [
    { expr:'(a + b) * d', lhs:'resultado',
      desc:'2-dir: R1 = a + b, cargá d en R3, multiplicá R1 = R1 * R3, guardá en c.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'LOAD R2, b', hint:'R2 = b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:()=>`R2 = b` },
        { instr:'ADD R1, R2', hint:'R1 = a + b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a + b` },
        { instr:'LOAD R3, d', hint:'R3 = d', check:r=>r.regWrites?.some(w=>w.reg==='R3'&&w.val===readMem(vars.d)), explain:()=>`R3 = d` },
        { instr:'MUL R1, R3', hint:'R1 = R1 * R3', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = (a + b) * d` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((readMem(vars.a)+readMem(vars.b))*readMem(vars.d))&0xFFFF
    },
    { expr:'(a + 5) * (b - d)', lhs:'resultado',
      desc:'2-dir: calculá (a+5) en R1 y (b-d) en R2 usando dos operandos.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'ADD R1, #5', hint:'R1 = a + 5', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'LOAD R2, b', hint:'R2 = b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:()=>`R2 = b` },
        { instr:'SUB R2, d', hint:'R2 = b - d', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = ${regs.R2}` },
        { instr:'MUL R1, R2', hint:'R1 = R1 * R2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((readMem(vars.a)+5)*((readMem(vars.b)-readMem(vars.d)+65536)&0xFFFF))&0xFFFF
    },
    { expr:'a * b - d / 2', lhs:'resultado',
      desc:'2-dir: calculá a*b y d/2 en registros separados y restalos.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'MUL R1, b', hint:'R1 = a * b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'LOAD R2, d', hint:'R2 = d', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.d)), explain:()=>`R2 = d` },
        { instr:'DIV R2, #2', hint:'R2 = d / 2', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = ${regs.R2}` },
        { instr:'SUB R1, R2', hint:'R1 = R1 - R2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((readMem(vars.a)*readMem(vars.b) - Math.floor(readMem(vars.d)/2) + 65536)&0xFFFF)
    },
  ],
  hard: [
    { expr:'(a + b)²', lhs:'cuadrado',
      desc:'2-dir: calculá a + b en R1 y multiplicá R1 por sí mismo (MUL R1, R1).',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'LOAD R2, b', hint:'R2 = b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:()=>`R2 = b` },
        { instr:'ADD R1, R2', hint:'R1 = a + b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a + b` },
        { instr:'MUL R1, R1', hint:'R1 = R1 * R1', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = (a + b)²` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((readMem(vars.a)+readMem(vars.b))**2)&0xFFFF
    },
    { expr:'(a + b * d - 5) * 2', lhs:'ecuacion',
      desc:'2-dir: evaluá b*d primero, sumá a, restá #5 y multiplicá por #2.',
      steps:[
        { instr:'LOAD R1, b', hint:'R1 = b', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.b)), explain:()=>`R1 = b` },
        { instr:'MUL R1, d', hint:'R1 = b * d', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'LOAD R2, a', hint:'R2 = a', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.a)), explain:()=>`R2 = a` },
        { instr:'ADD R1, R2', hint:'R1 = b*d + a', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'SUB R1, #5', hint:'R1 = R1 - 5', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'MUL R1, #2', hint:'R1 = R1 * 2', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>((((readMem(vars.a)+readMem(vars.b)*readMem(vars.d)-5+65536)&0xFFFF)*2)&0xFFFF)
    },
    { expr:'(a + b)² + d', lhs:'potencia',
      desc:'2-dir: elevá (a+b) al cuadrado en R1 y sumale d.',
      steps:[
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===readMem(vars.a)), explain:()=>`R1 = a` },
        { instr:'LOAD R2, b', hint:'R2 = b', check:r=>r.regWrites?.some(w=>w.reg==='R2'&&w.val===readMem(vars.b)), explain:()=>`R2 = b` },
        { instr:'ADD R1, R2', hint:'R1 = a + b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'MUL R1, R1', hint:'R1 = (a+b)²', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'LOAD R3, d', hint:'R3 = d', check:r=>r.regWrites?.some(w=>w.reg==='R3'&&w.val===readMem(vars.d)), explain:()=>`R3 = d` },
        { instr:'ADD R1, R3', hint:'R1 = (a+b)² + d', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = ${regs.R1}` },
        { instr:'STORE R1, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R1}` },
      ], result:()=>(((readMem(vars.a)+readMem(vars.b))**2)+readMem(vars.d))&0xFFFF
    },
  ],
};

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
    { expr:'(a + 5) * (b - d)', lhs:'resultado',
      desc:'Pila (RPN): evaluá (a+5), luego (b-d), multiplicá y guardá en c.',
      steps:[
        { instr:'PUSH a', hint:'empujá a', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH a` },
        { instr:'PUSH #5', hint:'empujá #5', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH #5` },
        { instr:'ADD', hint:'a + 5', check:r=>r.ok&&r.msg?.includes('ADD'), explain:()=>`ADD: a + 5` },
        { instr:'PUSH b', hint:'empujá b', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH b` },
        { instr:'PUSH d', hint:'empujá d', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH d` },
        { instr:'SUB', hint:'b - d', check:r=>r.ok&&r.msg?.includes('SUB'), explain:()=>`SUB: b - d` },
        { instr:'MUL', hint:'(a+5)*(b-d)', check:r=>r.ok&&r.msg?.includes('MUL'), explain:()=>`MUL: producto` },
        { instr:'POP c', hint:'guarda en c', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`POP c` },
      ], result:()=>((readMem(vars.a)+5)*((readMem(vars.b)-readMem(vars.d)+65536)&0xFFFF))&0xFFFF
    },
    { expr:'a * b - d / 2', lhs:'resultado',
      desc:'Pila (RPN): a b * d #2 / -',
      steps:[
        { instr:'PUSH a', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH a` },
        { instr:'PUSH b', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH b` },
        { instr:'MUL', hint:'a * b', check:r=>r.ok&&r.msg?.includes('MUL'), explain:()=>`MUL: a*b` },
        { instr:'PUSH d', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH d` },
        { instr:'PUSH #2', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`PUSH #2` },
        { instr:'DIV', hint:'d / 2', check:r=>r.ok&&r.msg?.includes('DIV'), explain:()=>`DIV: d/2` },
        { instr:'SUB', hint:'a*b - d/2', check:r=>r.ok&&r.msg?.includes('SUB'), explain:()=>`SUB: a*b - d/2` },
        { instr:'POP c', hint:'', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`POP c` },
      ], result:()=>((readMem(vars.a)*readMem(vars.b) - Math.floor(readMem(vars.d)/2) + 65536)&0xFFFF)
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
    { expr:'(a*(b+d)) + (a*(b+d))²', lhs:'parcial_dup',
      desc:'Ejercicio típico de 2º Parcial: usá DUP dos veces para reutilizar a*(b+d) con profundidad máxima de pila = 3.',
      steps:[
        { instr:'PUSH a', hint:'empujá a', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`Pila: [a]` },
        { instr:'PUSH b', hint:'empujá b', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`Pila: [a, b]` },
        { instr:'PUSH d', hint:'empujá d', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`Pila: [a, b, d] (profundidad máx = 3)` },
        { instr:'ADD', hint:'b + d', check:r=>r.ok&&r.msg?.includes('ADD'), explain:()=>`Pila: [a, b+d]` },
        { instr:'MUL', hint:'x = a*(b+d)', check:r=>r.ok&&r.msg?.includes('MUL'), explain:()=>`Pila: [x]` },
        { instr:'DUP', hint:'duplicá x', check:r=>r.ok&&r.msg?.includes('DUP'), explain:()=>`Pila: [x, x]` },
        { instr:'DUP', hint:'duplicá x otra vez para x²', check:r=>r.ok&&r.msg?.includes('DUP'), explain:()=>`Pila: [x, x, x]` },
        { instr:'MUL', hint:'x²', check:r=>r.ok&&r.msg?.includes('MUL'), explain:()=>`Pila: [x, x²]` },
        { instr:'ADD', hint:'x + x²', check:r=>r.ok&&r.msg?.includes('ADD'), explain:()=>`Pila: [x + x²]` },
        { instr:'POP c', hint:'guarda en c', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`POP c` },
      ], result:()=>{ const x = readMem(vars.a)*(readMem(vars.b)+readMem(vars.d)); return (x + x*x)&0xFFFF; }
    },
    { expr:'a³ (con DUP)', lhs:'cubo',
      desc:'Pila óptima: empujá a, duplicá dos veces con DUP y multiplicá.',
      steps:[
        { instr:'PUSH a', hint:'', check:r=>r.ok&&r.msg?.includes('PUSH'), explain:()=>`Pila: [a]` },
        { instr:'DUP', hint:'[a, a]', check:r=>r.ok&&r.msg?.includes('DUP'), explain:()=>`Pila: [a, a]` },
        { instr:'DUP', hint:'[a, a, a]', check:r=>r.ok&&r.msg?.includes('DUP'), explain:()=>`Pila: [a, a, a]` },
        { instr:'MUL', hint:'a²', check:r=>r.ok&&r.msg?.includes('MUL'), explain:()=>`Pila: [a, a²]` },
        { instr:'MUL', hint:'a³', check:r=>r.ok&&r.msg?.includes('MUL'), explain:()=>`Pila: [a³]` },
        { instr:'POP c', hint:'', check:r=>r.ok&&r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`POP c` },
      ], result:()=>(readMem(vars.a)**3)&0xFFFF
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
    { expr:'(a + 5) * (b - d)', lhs:'resultado',
      desc:'1-dir (solo 1 acumulador): guardá b-d temporalmente en c, calculá a+5 y multiplicá por c.',
      steps:[
        { instr:'LOAD b', hint:'ACC = b', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.b)), explain:()=>`ACC = b` },
        { instr:'SUB d', hint:'ACC = b - d', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = b - d` },
        { instr:'STORE c', hint:'guarda temporal en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = b - d` },
        { instr:'LOAD a', hint:'ACC = a', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.a)), explain:()=>`ACC = a` },
        { instr:'ADD #5', hint:'ACC = a + 5', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = a + 5` },
        { instr:'MUL c', hint:'ACC = (a+5) * (b-d)', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = (a+5)*(b-d)` },
        { instr:'STORE c', hint:'guarda resultado en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R0}` },
      ], result:()=>((readMem(vars.a)+5)*((readMem(vars.b)-readMem(vars.d)+65536)&0xFFFF))&0xFFFF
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
    { expr:'(a + b * d - 5) * 2', lhs:'ecuacion',
      desc:'1-dir: empezá por b*d en ACC, sumá a, restá #5 y multiplicá por #2.',
      steps:[
        { instr:'LOAD b', hint:'ACC = b', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.b)), explain:()=>`ACC = b` },
        { instr:'MUL d', hint:'ACC = b * d', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = b*d` },
        { instr:'ADD a', hint:'ACC = a + b*d', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = a + b*d` },
        { instr:'SUB #5', hint:'ACC = ACC - 5', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = ${regs.R0}` },
        { instr:'MUL #2', hint:'ACC = ACC * 2', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = ${regs.R0}` },
        { instr:'STORE c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R0}` },
      ], result:()=>((((readMem(vars.a)+readMem(vars.b)*readMem(vars.d)-5+65536)&0xFFFF)*2)&0xFFFF)
    },
    { expr:'a² + b', lhs:'potencia',
      desc:'1-dir: calculá a² en ACC (LOAD a; MUL a) y sumale b.',
      steps:[
        { instr:'LOAD a', hint:'ACC = a', check:r=>r.regWrites?.some(w=>w.reg==='R0'&&w.val===readMem(vars.a)), explain:()=>`ACC = a` },
        { instr:'MUL a', hint:'ACC = a²', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = a²` },
        { instr:'ADD b', hint:'ACC = a² + b', check:r=>r.regWrites?.some(w=>w.reg==='R0'), explain:()=>`ACC = a² + b` },
        { instr:'STORE c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R0}` },
      ], result:()=>((readMem(vars.a)**2)+readMem(vars.b))&0xFFFF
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
    { expr:'a * 4 (potencia de 2 con lsh)', lhs:'a_por_4',
      desc:'0CUNS no tiene MUL: multiplicá a por 4 (2²) desplazando 2 bits a la izquierda con lsh.',
      steps:[
        { instr:'lda R1, 16', hint:'base = 0x10', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===16), explain:()=>`R1 = 16` },
        { instr:'load R2, 0(R1)', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = a` },
        { instr:'lda R3, 2', hint:'desplazamiento = 2 bits', check:r=>r.regWrites?.some(w=>w.reg==='R3'&&w.val===2), explain:()=>`R3 = 2` },
        { instr:'lsh R4, R2, R3', hint:'R4 = a << 2 = a * 4', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:()=>`R4 = a * 4 = ${regs.R4}` },
        { instr:'store R4, 4(R1)', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R4}` },
      ], result:()=>(readMem(vars.a)<<2)&0xFFFF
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
    { expr:'(a * 2) + (b / 2) (0CUNS)', lhs:'shifts',
      desc:'0CUNS: usá lsh por 1 bit (×2) y rsh por 1 bit (÷2), luego sumá.',
      steps:[
        { instr:'lda R1, 16', hint:'base = 16', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===16), explain:()=>`R1 = 16` },
        { instr:'load R2, 0(R1)', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = a` },
        { instr:'load R3, 2(R1)', hint:'carga b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:()=>`R3 = b` },
        { instr:'lda R4, 1', hint:'1 bit', check:r=>r.regWrites?.some(w=>w.reg==='R4'&&w.val===1), explain:()=>`R4 = 1` },
        { instr:'lsh R5, R2, R4', hint:'R5 = a * 2', check:r=>r.regWrites?.some(w=>w.reg==='R5'), explain:()=>`R5 = a*2 = ${regs.R5}` },
        { instr:'rsh R6, R3, R4', hint:'R6 = b / 2', check:r=>r.regWrites?.some(w=>w.reg==='R6'), explain:()=>`R6 = b/2 = ${regs.R6}` },
        { instr:'add R7, R5, R6', hint:'R7 = R5 + R6', check:r=>r.regWrites?.some(w=>w.reg==='R7'), explain:()=>`R7 = ${regs.R7}` },
        { instr:'store R7, 4(R1)', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R7}` },
      ], result:()=>(((readMem(vars.a)<<1)&0xFFFF) + (readMem(vars.b)>>>1))&0xFFFF
    },
    { expr:'(a - b) * 4 (0CUNS)', lhs:'ecuacion',
      desc:'0CUNS: restá a - b con sub y multiplicá por 4 desplazando 2 bits con lsh.',
      steps:[
        { instr:'lda R1, 16', hint:'base = 16', check:r=>r.regWrites?.some(w=>w.reg==='R1'&&w.val===16), explain:()=>`R1 = 16` },
        { instr:'load R2, 0(R1)', hint:'carga a', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = a` },
        { instr:'load R3, 2(R1)', hint:'carga b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:()=>`R3 = b` },
        { instr:'sub R4, R2, R3', hint:'R4 = a - b', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:()=>`R4 = ${regs.R4}` },
        { instr:'lda R5, 2', hint:'2 bits', check:r=>r.regWrites?.some(w=>w.reg==='R5'&&w.val===2), explain:()=>`R5 = 2` },
        { instr:'lsh R6, R4, R5', hint:'R6 = (a - b) * 4', check:r=>r.regWrites?.some(w=>w.reg==='R6'), explain:()=>`R6 = ${regs.R6}` },
        { instr:'store R6, 4(R1)', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R6}` },
      ], result:()=>((((readMem(vars.a)-readMem(vars.b)+65536)&0xFFFF)<<2)&0xFFFF)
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
    {
      expr: '(a + 5) * (b - d)', lhs: 'ecuacion',
      desc: 'Ecuación con constante inmediata y paréntesis: calculá cada factor y multiplicá.',
      steps: [
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a` },
        { instr:'ADD R2, R1, #5', hint:'R2 = a + 5', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = a + 5 = ${regs.R2}` },
        { instr:'LOAD R3, b', hint:'R3 = b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:()=>`R3 = b` },
        { instr:'LOAD R4, d', hint:'R4 = d', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:()=>`R4 = d` },
        { instr:'SUB R5, R3, R4', hint:'R5 = b - d', check:r=>r.regWrites?.some(w=>w.reg==='R5'), explain:()=>`R5 = b - d = ${regs.R5}` },
        { instr:'MUL R6, R2, R5', hint:'R6 = (a+5)*(b-d)', check:r=>r.regWrites?.some(w=>w.reg==='R6'), explain:()=>`R6 = ${regs.R6}` },
        { instr:'STORE R6, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R6}` },
      ],
      result: () => ((readMem(vars.a)+5)*((readMem(vars.b)-readMem(vars.d)+65536)&0xFFFF))&0xFFFF
    },
    {
      expr: 'a * b - d / 2', lhs: 'ecuacion_div',
      desc: 'Precedencia: calculá a×b y d÷2 por separado, luego restá.',
      steps: [
        { instr:'LOAD R1, a', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a` },
        { instr:'LOAD R2, b', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = b` },
        { instr:'MUL R3, R1, R2', hint:'R3 = a * b', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:()=>`R3 = ${regs.R3}` },
        { instr:'LOAD R4, d', hint:'', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:()=>`R4 = d` },
        { instr:'DIV R5, R4, #2', hint:'R5 = d / 2', check:r=>r.regWrites?.some(w=>w.reg==='R5'), explain:()=>`R5 = ${regs.R5}` },
        { instr:'SUB R6, R3, R5', hint:'R6 = a*b - d/2', check:r=>r.regWrites?.some(w=>w.reg==='R6'), explain:()=>`R6 = ${regs.R6}` },
        { instr:'STORE R6, c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R6}` },
      ],
      result: () => ((readMem(vars.a)*readMem(vars.b) - Math.floor(readMem(vars.d)/2) + 65536)&0xFFFF)
    },
    {
      expr: '(a*(b+d) + (b+d)) * (b+d)', lhs: 'factor_comun',
      desc: 'Ecuación compleja estilo parcial: calculá (b+d) una sola vez en R3 y reutilizalo.',
      steps: [
        { instr:'LOAD R1, b', hint:'R1 = b', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = b` },
        { instr:'LOAD R2, d', hint:'R2 = d', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = d` },
        { instr:'ADD R3, R1, R2', hint:'R3 = b + d', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:()=>`R3 = b+d = ${regs.R3}` },
        { instr:'LOAD R4, a', hint:'R4 = a', check:r=>r.regWrites?.some(w=>w.reg==='R4'), explain:()=>`R4 = a` },
        { instr:'MUL R5, R4, R3', hint:'R5 = a*(b+d)', check:r=>r.regWrites?.some(w=>w.reg==='R5'), explain:()=>`R5 = ${regs.R5}` },
        { instr:'ADD R5, R5, R3', hint:'R5 = a*(b+d) + (b+d)', check:r=>r.regWrites?.some(w=>w.reg==='R5'), explain:()=>`R5 = ${regs.R5}` },
        { instr:'MUL R6, R5, R3', hint:'R6 = R5 * (b+d)', check:r=>r.regWrites?.some(w=>w.reg==='R6'), explain:()=>`R6 = ${regs.R6}` },
        { instr:'STORE R6, c', hint:'guarda en c', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R6}` },
      ],
      result: () => { const s = readMem(vars.b)+readMem(vars.d); return (((readMem(vars.a)*s + s)*s)&0xFFFF); }
    },
    {
      expr: 'a³ (potencia cúbica)', lhs: 'cubo',
      desc: 'Calculá a³ en RISC multiplicando a×a y luego por a.',
      steps: [
        { instr:'LOAD R1, a', hint:'R1 = a', check:r=>r.regWrites?.some(w=>w.reg==='R1'), explain:()=>`R1 = a` },
        { instr:'MUL R2, R1, R1', hint:'R2 = a²', check:r=>r.regWrites?.some(w=>w.reg==='R2'), explain:()=>`R2 = a² = ${regs.R2}` },
        { instr:'MUL R3, R2, R1', hint:'R3 = a³', check:r=>r.regWrites?.some(w=>w.reg==='R3'), explain:()=>`R3 = a³ = ${regs.R3}` },
        { instr:'STORE R3, c', hint:'', check:r=>r.memWrites?.some(w=>w.addr===vars.c), explain:()=>`MEM[c] = ${regs.R3}` },
      ],
      result: () => (readMem(vars.a)**3)&0xFFFF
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
  regs = createRegs();
  stack = [];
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

  // Snapshot state in case instruction fails or is incorrect
  const prevRegs = { ...regs };
  const prevMem = [...mem];
  const prevStack = [...stack];
  const prevModMem = new Set(modifiedMem);

  // Execute the instruction
  const r = executeInstruction(raw);

  if (!r.ok) {
    regs = prevRegs; mem = prevMem; stack = prevStack; modifiedMem = prevModMem;
    inp.classList.add('err-inp');
    const err = document.getElementById(`step-err-${idx}`);
    err.textContent = r.err;
    err.classList.add('show');
    setTimeout(() => { inp.classList.remove('err-inp'); }, 500);
    return;
  }

  const step = currentChallenge.steps[idx];
  const correct = step.check(r);

  if (!correct) {
    regs = prevRegs; mem = prevMem; stack = prevStack; modifiedMem = prevModMem;
    renderRegs(); renderMemGrid(); renderVarBindings();
    inp.classList.add('err-inp');
    const err = document.getElementById(`step-err-${idx}`);

    // Smart hint
    let hint = `La instrucción ejecutó (${r.msg}) pero no produce el resultado esperado.`;
    if (r.regWrites?.length > 0) {
      hint += ` Chequeá el registro de destino (necesitás ${step.instr.split(' ')[1]?.replace(',','')}).`;
    }
    err.textContent = hint;
    err.classList.add('show');
    setTimeout(() => { inp.classList.remove('err-inp'); }, 500);
    return;
  }

  // Apply side effects only when correct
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

