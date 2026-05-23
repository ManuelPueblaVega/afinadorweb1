# Afinador de Instrumentos Musicales Web

Este documento define la arquitectura y especificaciones del afinador de instrumentos musicales web en HTML, CSS y JavaScript puro.

## Especificaciones Generales

El proyecto consta de una interfaz web reactiva que captura audio del micrófono en tiempo real para estimar la frecuencia del sonido emitido, identificar el instrumento y cuerda más cercanos, y dar retroalimentación visual al usuario sobre la afinación.

## Requisitos y Reglas de Diseño

### 1. Reglas Visuales 🎨
*   **Aguja Clásica**: Una aguja indicadora que gira en un dial (semi-círculo o arco de calibración).
    *   **Izquierda (Falta Tensión / Bemol)**: Valores de desviación menores a 0 (hasta -50 cents). Indica que la cuerda está baja.
    *   **Derecha (Sobra Tensión / Sostenido)**: Valores de desviación mayores a 0 (hasta +50 cents). Indica que la cuerda está alta.
*   **Indicador de Color**:
    *   **Rojo (Por defecto / Fuera de rango)**: La aguja y el fondo del dial deben ser de color rojo o tener un resplandor cálido/alerta cuando la cuerda no está bien afinada.
    *   **Verde (En rango de tolerancia)**: Cambia a verde brillante de forma dinámica cuando la frecuencia entra en el rango aceptable.
*   **Tolerancia Aceptable**: Rango de tolerancia de **±3 cents** respecto a la frecuencia objetivo, garantizando precisión suficiente para el oído humano.
*   **Diseño Premium**: Interfaz oscura moderna (Charcoal/Slate), paneles con efecto de vidrio esmerilado (`backdrop-filter: blur`), tipografía elegante (`Outfit` o `Inter`), transiciones fluidas y micro-interacciones interactivas.

### 2. Reglas de Lógica 🧠
*   **Selección de Instrumento**: Permite alternar entre los siguientes modos:
    *   **Guitarra** (Estándar): E2 (82.41 Hz), A2 (110.00 Hz), D3 (146.83 Hz), G3 (196.00 Hz), B3 (246.94 Hz), E4 (329.63 Hz).
    *   **Ukelele**: G4 (392.00 Hz), C4 (261.63 Hz), E4 (329.63 Hz), A4 (440.00 Hz).
    *   **Violín**: G3 (196.00 Hz), D4 (293.66 Hz), A4 (440.00 Hz), E5 (659.25 Hz).
    *   **Bajo**: E1 (41.20 Hz), A1 (55.00 Hz), D2 (73.42 Hz), G2 (98.00 Hz).
    *   **Cromático**: Detección dinámica de cualquier nota de la escala temperada de 12 tonos ($A_4 = 440$ Hz).
*   **Detección Automática de Cuerda**: 
    *   Al recibir una señal de sonido, el sistema busca en el mapa del instrumento seleccionado la frecuencia objetivo más cercana.
    *   Identifica automáticamente la cuerda y actualiza la visualización de la aguja con respecto a esa nota.

### 3. Procesamiento de Audio
*   **Web Audio API**:
    *   Creación de un `AudioContext`.
    *   Captura del stream del micrófono con `getUserMedia`.
    *   Uso de `AnalyserNode` para la captura de muestras en el dominio del tiempo.
*   **Algoritmo de Detección de Pitch**:
    *   **Autocorrelación con Interpolación Parabólica**: Permite una estimación de alta precisión de la frecuencia fundamental eliminando ruidos y estimando sub-muestras para calcular la desviación exacta en cents.
*   **Cálculo de Desviación**:
    *   $\text{cents} = 1200 \times \log_2(f_{\text{detectada}} / f_{\text{objetivo}})$.
    *   Mapeo de la desviación (de -50 a +50 cents) a un rango de rotación física de la aguja (de -45° a +45°).

## Estructura del Código

1.  `index.html`: Estructura semántica, panel de control de instrumentos, canvas/SVG para el dial y la aguja, indicadores numéricos de frecuencia y nota.
2.  `style.css`: Estilos visuales del tema oscuro, transiciones para la aguja, efectos de glow y adaptabilidad a dispositivos móviles.
3.  `app.js`: Inicialización de audio, bucle de animación para la captura del buffer, lógica de correlación matemática, detección de cuerdas y actualización del DOM.
