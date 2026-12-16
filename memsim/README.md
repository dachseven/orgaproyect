# MEM_SIM v4.0 — Simulador de Memoria

Simulador interactivo de arquitecturas de computadoras para la materia **Organización de Computadoras**.

## 🚀 Uso

Abrí `index.html` directamente en el navegador — no requiere servidor ni dependencias.

También podés servirlo localmente con:
```bash
python3 -m http.server 8080
# luego abrí http://localhost:8080
```

## 📁 Estructura del proyecto

```
memsim/
├── index.html          # HTML principal + estructura de la UI
├── css/
│   └── styles.css      # Todos los estilos (tema oscuro, layout, componentes)
└── js/
    ├── state.js        # Estado global, definiciones de arquitecturas, setArch()
    ├── simulator.js    # Motor de simulación: analyzeProgram, executeInstruction
    ├── exercises.js    # Ejercicios guiados: desafíos, checkStep, hints
    ├── sandbox.js      # Modo sandbox libre: runSandbox, presets, 0CUNS runner
    ├── ui.js           # Renderizado UI: tabs, tabla de ops, guía, variables
    └── cpuview.js      # Vista CPU: stepper paso a paso, SVG interactivo, modos dir.
```

## 🗂️ Descripción de módulos JS

| Archivo | Responsabilidad |
|---|---|
| `state.js` | Variables globales (`mem`, `regs`, `vars`), `ARCH_DEFS`, `setArch()` |
| `simulator.js` | `analyzeProgram()`, `executeInstruction()`, `readMem()`, `writeMem()`, `renderMemGrid()`, `renderRegs()` |
| `exercises.js` | `getChallengesForArch()`, `newChallenge()`, `renderSteps()`, `checkStep()`, `showHint()` |
| `sandbox.js` | `runSandbox()`, `runOcunsProgram()`, `finalizeSandboxOutput()`, presets, `clearEditor()` |
| `ui.js` | `switchTab()`, `renderOpsTable()`, `renderGuide()`, `addVariable()`, `renderOCUNSTable()`, helpers |
| `cpuview.js` | `stepperNext()`, `stepperReset()`, `updateSVGRegs()`, `updateSVGMem()`, `showAddrMode()`, `ADDR_MODE_CONTENT` |

## 🏗️ Arquitecturas soportadas

- **RISC** — Load/Store puro, 3 operandos
- **CISC** — ALU con acceso directo a memoria
- **0 dir.** — Arquitectura de pila (PUSH/POP)
- **0CUNS** — ISA educativa de la cátedra
- **1 dir.** — Acumulador implícito
- **1.5 dir.** — Registro implícito
- **2 dir.** — Dos operandos
- **3 dir.** — Tres operandos

## ✨ Funcionalidades

- **Ejercicios guiados** con corrección automática paso a paso
- **Sandbox** con ejecución de código ensamblador libre
- **Paso a paso** con traza de ejecución y estado de registros
- **CPU Visual** — diagrama SVG interactivo con ciclo Fetch-Decode-Execute
- **Tabla de instrucciones** filtrada por arquitectura
- **Guía de arquitecturas** con ejemplos y comparativas
- **Modos de direccionamiento** con visualizaciones SVG animadas
- **Explicación con IA** (requiere API key de Anthropic configurada)
