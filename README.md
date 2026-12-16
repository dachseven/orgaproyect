# ORGAPROYECT

**Laboratorios interactivos para estudiar Organización de Computadoras**

OrgaProyect reúne dos aplicaciones de estudio en un mismo sitio: MEMSIM, para observar cómo se ejecutan instrucciones y se relacionan el procesador y la memoria, y OrgaLab, para practicar representaciones numéricas y resolución de ejercicios de los trabajos prácticos 2 a 6.

Es un proyecto personal que desarrollé como apoyo para estudiar la materia **Organización de Computadoras**, de segundo año de la carrera de **Ingeniería en Sistemas de Información de la Universidad Nacional del Sur (UNS)**. La idea es poder probar conceptos, seguir los cálculos y comparar los resultados con la resolución hecha a mano.

## Aplicaciones

### MEMSIM

Simulador educativo de arquitecturas y ejecución de programas. Permite:

- Escribir y ejecutar instrucciones en un sandbox.
- Avanzar paso a paso y seguir los cambios en registros y memoria.
- Visualizar el recorrido de datos entre los componentes de un procesador.
- Comparar arquitecturas y modos de direccionamiento.
- Consultar ejercicios, instrucciones y una guía de arquitectura.

### OrgaLab

Laboratorio de práctica para los temas de los TP 2 a 6. Incluye:

- Conversión entre bases, representación de enteros y complementos.
- Un parser de expresiones con literales decimales, binarios, octales y hexadecimales, variables y operadores aritméticos.
- Cálculos de punto fijo y punto flotante, formatos IEEE 754 y formatos configurables.
- Redondeo y análisis de bits de guarda, redondeo y sticky (GRS).
- Ejercicios de paridad, CRC, códigos Hamming, distancia y redundancia.
- Desarrollo guiado con operaciones intermedias para revisar cada cálculo.
- Una hoja libre y una tabla para organizar cuentas propias.

Las herramientas están pensadas para acompañar la práctica: se puede resolver primero en papel y luego usar los laboratorios para observar el procedimiento, comprobar resultados y entender dónde aparece un error.

## Cómo abrirlo

No hace falta instalar dependencias ni configurar un servidor. Abrí [`index.html`](index.html) en un navegador moderno y elegí MEMSIM u OrgaLab. Cada aplicación también se puede abrir por separado desde su carpeta.

Los cálculos se realizan en el navegador. El proyecto no necesita una cuenta ni un servicio externo para usar sus funciones principales.

## Organización del repositorio

```text
orgaproyect/
├── index.html                 Portal de entrada a los laboratorios
├── memsim/
│   ├── index.html             Simulador de CPU, memoria y arquitecturas
│   ├── js/                    Simulación, ejercicios, interfaz y visualización
│   └── css/                   Estilos y temas de MEMSIM
├── simulador-tps/
│   ├── index.html             Laboratorio de los TP 2 a 6
│   ├── app.js                 Cálculos, parser, ejercicios e interacciones
│   └── styles.css             Interfaz y estilos de OrgaLab
└── parciales y practicos/
    └── tp teorico/            Consignas en PDF usadas como material de referencia
```

## Tecnologías

El proyecto está construido con **HTML, CSS y JavaScript**, sin frameworks ni proceso de compilación. La interfaz es adaptable a distintos tamaños de pantalla. Las visualizaciones interactivas de MEMSIM usan SVG; OrgaLab presenta los cálculos en el navegador y permite cambiar entre temas claro y oscuro.

## Mi participación

Programé las aplicaciones y sus funcionalidades: la lógica de simulación, los cálculos y el parser, los ejercicios, las visualizaciones y la interfaz. También trabajé en la organización de los contenidos y en el diseño visual de los laboratorios.

Usé inteligencia artificial como apoyo para estudiar tecnologías que no conocía, investigar alternativas de implementación y explorar decisiones de diseño. La utilicé como herramienta de consulta durante el desarrollo; el objetivo, las decisiones y la integración del proyecto forman parte de mi trabajo.

## Alcance

OrgaProyect es una herramienta personal de estudio. Los procedimientos y ejercicios sirven para practicar y contrastar métodos, pero conviene verificar las convenciones de representación y los criterios de cada consigna con el material de la cátedra.
