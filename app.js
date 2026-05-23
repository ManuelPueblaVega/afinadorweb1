/* ==========================================================================
   Afinador Web - Lógica de Audio y UI (Pure JS)
   ========================================================================== */

// Configuración de Instrumentos y Cuerdas
const INSTRUMENTS = {
    guitar: {
        name: 'Guitarra (Estándar)',
        cutoff: 600, // Corte de filtro paso bajo (Hz)
        fftSize: 2048,
        strings: [
            { note: 'E', octave: 4, freq: 329.63, label: '1ª' },
            { note: 'B', octave: 3, freq: 246.94, label: '2ª' },
            { note: 'G', octave: 3, freq: 196.00, label: '3ª' },
            { note: 'D', octave: 3, freq: 146.83, label: '4ª' },
            { note: 'A', octave: 2, freq: 110.00, label: '5ª' },
            { note: 'E', octave: 2, freq: 82.41,  label: '6ª' }
        ]
    },
    ukulele: {
        name: 'Ukelele (Estándar)',
        cutoff: 1000,
        fftSize: 2048,
        strings: [
            { note: 'A', octave: 4, freq: 440.00, label: '1ª' },
            { note: 'E', octave: 4, freq: 329.63, label: '2ª' },
            { note: 'C', octave: 4, freq: 261.63, label: '3ª' },
            { note: 'G', octave: 4, freq: 392.00, label: '4ª' }
        ]
    },
    violin: {
        name: 'Violín (Estándar)',
        cutoff: 1500,
        fftSize: 2048,
        strings: [
            { note: 'E', octave: 5, freq: 659.25, label: '1ª' },
            { note: 'A', octave: 4, freq: 440.00, label: '2ª' },
            { note: 'D', octave: 4, freq: 293.66, label: '3ª' },
            { note: 'G', octave: 3, freq: 196.00, label: '4ª' }
        ]
    },
    bass: {
        name: 'Bajo Eléctrico',
        cutoff: 300,
        fftSize: 4096, // Mayor tamaño de buffer para frecuencias graves
        strings: [
            { note: 'G', octave: 2, freq: 98.00, label: '1ª' },
            { note: 'D', octave: 2, freq: 73.42, label: '2ª' },
            { note: 'A', octave: 1, freq: 55.00, label: '3ª' },
            { note: 'E', octave: 1, freq: 41.20, label: '4ª' }
        ]
    },
    chromatic: {
        name: 'Cromático',
        cutoff: 1200,
        fftSize: 2048,
        strings: [] // No predefinidas, se detectan dinámicamente
    }
};

// Traducciones de notas al Español
const NOTE_NAMES_ES = {
    'C': 'Do', 'C#': 'Do#', 'D': 'Re', 'D#': 'Re#', 'E': 'Mi', 'F': 'Fa',
    'F#': 'Fa#', 'G': 'Sol', 'G#': 'Sol#', 'A': 'La', 'A#': 'La#', 'B': 'Si'
};

const NOTE_NAMES_EN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

// Estados globales
let currentInstrumentKey = 'guitar';
let audioContext = null;
let analyser = null;
let biquadFilter = null;
let micStream = null;
let sourceNode = null;
let isTuning = false;
let animationFrameId = null;

// Sintetizador para reproducir notas de referencia
let referenceOscillator = null;
let referenceGain = null;
let activeReferenceStringIndex = null;

// Elementos del DOM
const instrumentButtons = document.querySelectorAll('.instrument-btn');
const stringsContainer = document.getElementById('strings-container');
const needleGroup = document.getElementById('needle-group');
const detectedNoteEl = document.getElementById('detected-note');
const centsLabelEl = document.getElementById('target-cents-label');
const detectedFreqEl = document.getElementById('detected-freq');
const targetFreqEl = document.getElementById('target-freq');
const centsDeviationEl = document.getElementById('cents-deviation');
const toggleTunerBtn = document.getElementById('toggle-tuner-btn');
const statusMessageEl = document.getElementById('status-message');

// Tolerancia de afinación aceptable (en cents)
const TUNING_TOLERANCE = 3.0;

// Inicializar la interfaz al cargar
window.addEventListener('DOMContentLoaded', () => {
    setupInstrumentSelectors();
    renderStringsVisualizer();
});

// Configurar los botones de instrumentos
function setupInstrumentSelectors() {
    instrumentButtons.forEach(button => {
        button.addEventListener('click', () => {
            const instKey = button.getAttribute('data-instrument');
            if (instKey === currentInstrumentKey) return;

            // Cambiar clase activa
            instrumentButtons.forEach(btn => btn.classList.remove('active'));
            button.classList.add('active');

            // Detener tono de referencia si está sonando
            stopReferenceTone();

            // Configurar nuevo instrumento
            currentInstrumentKey = instKey;
            renderStringsVisualizer();
            resetDisplay();

            // Si el afinador está activo, reconfigurar el nodo de audio
            if (isTuning && audioContext) {
                configureAudioNodes();
            }
        });
    });
}

// Renderizar la visualización de las cuerdas en el contenedor
function renderStringsVisualizer() {
    stringsContainer.innerHTML = '';
    const strings = INSTRUMENTS[currentInstrumentKey].strings;

    if (strings.length === 0) {
        stringsContainer.innerHTML = '<div class="section-title" style="margin-bottom:0;">Modo Cromático Activo - Toca cualquier nota</div>';
        return;
    }

    strings.forEach((str, index) => {
        const card = document.createElement('div');
        card.className = 'string-card';
        card.setAttribute('data-index', index);
        card.title = `Haz clic para reproducir el tono de referencia: ${str.freq} Hz`;

        const noteSpan = document.createElement('span');
        noteSpan.className = 'string-note';
        // Mostrar nota en español
        noteSpan.textContent = translateNoteName(str.note);

        const octaveSpan = document.createElement('span');
        octaveSpan.className = 'string-octave';
        octaveSpan.textContent = `${str.label} (${str.note}${str.octave})`;

        card.appendChild(noteSpan);
        card.appendChild(octaveSpan);

        // Evento para reproducir sonido de referencia
        card.addEventListener('click', (e) => {
            e.stopPropagation();
            playReferenceTone(str.freq, index);
        });

        stringsContainer.appendChild(card);
    });
}

// Limpiar visualización de afinación
function resetDisplay() {
    document.body.classList.remove('in-tune');
    needleGroup.style.transform = 'rotate(0deg)';
    detectedNoteEl.textContent = '-';
    centsLabelEl.textContent = 'Silencio';
    detectedFreqEl.innerHTML = `0.0 <span class="unit">Hz</span>`;
    targetFreqEl.innerHTML = `0.0 <span class="unit">Hz</span>`;
    centsDeviationEl.innerHTML = `0 <span class="unit">cents</span>`;
    
    // Quitar strings activos
    const cards = document.querySelectorAll('.string-card');
    cards.forEach(c => c.classList.remove('active'));
}

// Traducir notación inglesa a española
function translateNoteName(englishNote) {
    return NOTE_NAMES_ES[englishNote] || englishNote;
}

// Obtener detalles de una frecuencia nota en la escala temperada cromática (Cromático)
function getChromaticTarget(frequency) {
    // Calcular número MIDI de nota
    const n = Math.round(12 * Math.log2(frequency / 440) + 69);
    const octave = Math.floor(n / 12) - 1;
    const noteIndex = (n % 12 + 12) % 12;
    const englishNoteName = NOTE_NAMES_EN[noteIndex];
    const spanishNoteName = translateNoteName(englishNoteName);
    
    const targetFreq = 440 * Math.pow(2, (n - 69) / 12);
    
    return {
        noteName: spanishNoteName,
        octave: octave,
        freq: targetFreq,
        fullName: `${spanishNoteName}${octave}`
    };
}

// Iniciar/Detener Afinador
toggleTunerBtn.addEventListener('click', () => {
    if (isTuning) {
        stopTuning();
    } else {
        startTuning();
    }
});

// Arrancar captura de micrófono
async function startTuning() {
    stopReferenceTone(); // Apagar tonos de referencia

    try {
        statusMessageEl.textContent = 'Solicitando acceso al micrófono...';
        
        micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false
            }
        });

        // Crear contexto de audio
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContextClass();
        
        // Asegurar que el contexto esté activo (muchos navegadores suspenden el contexto inicialmente)
        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }
        
        configureAudioNodes();

        isTuning = true;
        toggleTunerBtn.classList.add('listening');
        toggleTunerBtn.innerHTML = `<span class="btn-icon">⏹</span><span class="btn-text">Detener Afinador</span>`;
        statusMessageEl.textContent = 'Escuchando... Toca una cuerda.';

        // Iniciar bucle de procesamiento
        processAudio();

    } catch (err) {
        console.error('Error al acceder al micrófono:', err);
        statusMessageEl.textContent = 'Error: No se pudo acceder al micrófono. Asegúrate de dar permisos e iniciar desde un servidor local (HTTPS/Localhost).';
        resetDisplay();
    }
}

// Configurar filtros y analizadores en el grafo de audio
function configureAudioNodes() {
    if (!audioContext || !micStream) return;

    // Desconectar nodos previos si existen
    if (sourceNode) sourceNode.disconnect();
    if (biquadFilter) biquadFilter.disconnect();
    if (analyser) analyser.disconnect();

    const instConfig = INSTRUMENTS[currentInstrumentKey];

    // Conectar el micrófono
    sourceNode = audioContext.createMediaStreamSource(micStream);

    // Crear filtro paso-bajo para limpiar armónicos agudos y ruido
    biquadFilter = audioContext.createBiquadFilter();
    biquadFilter.type = 'lowpass';
    biquadFilter.frequency.setValueAtTime(instConfig.cutoff, audioContext.currentTime);

    // Analizador de señal temporal
    analyser = audioContext.createAnalyser();
    analyser.fftSize = instConfig.fftSize;

    // Conexiones: Mic -> Filtro Paso Bajo -> Analizador
    sourceNode.connect(biquadFilter);
    biquadFilter.connect(analyser);
}

// Detener el afinador
function stopTuning() {
    isTuning = false;
    toggleTunerBtn.classList.remove('listening');
    toggleTunerBtn.innerHTML = `<span class="btn-icon">🎤</span><span class="btn-text">Iniciar Afinador</span>`;
    statusMessageEl.textContent = 'Afinador inactivo. Haz clic en Iniciar.';

    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }

    if (micStream) {
        micStream.getTracks().forEach(track => track.stop());
        micStream = null;
    }

    if (audioContext) {
        audioContext.close();
        audioContext = null;
    }

    resetDisplay();
}

// Bucle de animación para analizar audio recursivamente
function processAudio() {
    if (!isTuning || !analyser) return;

    const bufferLength = analyser.fftSize;
    const dataArray = new Float32Array(bufferLength);
    analyser.getFloat32TimeDomainData(dataArray);

    // Ejecutar algoritmo de autocorrelación
    const pitch = autoCorrelate(dataArray, audioContext.sampleRate);

    if (pitch !== -1 && pitch > 30 && pitch < 2000) {
        updateTunerUI(pitch);
    } else {
        // En caso de silencio o pitch no reconocible
        // No reiniciamos todo de golpe para evitar que la aguja baile a 0
        // Simplemente dejamos la aguja en su sitio o la bajamos lentamente
        // Pero para dar feedback directo, actualizamos el texto de cents a silencio si dura mucho
        centsLabelEl.textContent = 'Escuchando...';
    }

    animationFrameId = requestAnimationFrame(processAudio);
}

// Algoritmo de Autocorrelación de Tiempo para detección de Pitch
function autoCorrelate(buffer, sampleRate) {
    const SIZE = buffer.length;
    
    // 1. Calcular el RMS (Energía de la señal)
    let rms = 0;
    for (let i = 0; i < SIZE; i++) {
        const val = buffer[i];
        rms += val * val;
    }
    rms = Math.sqrt(rms / SIZE);

    // Si la señal es muy débil (sensibilidad incrementada a 0.004), no intentamos detectar tono
    if (rms < 0.004) {
        return -1;
    }

    // 2. Definir rango de búsqueda en base a frecuencias típicas de instrumentos (35Hz a 1000Hz)
    const minFreq = 35;
    const maxFreq = 1000;
    const maxPeriod = Math.floor(sampleRate / minFreq);
    const minPeriod = Math.floor(sampleRate / maxFreq);

    const maxShift = Math.min(maxPeriod, Math.floor(SIZE / 2));
    const minShift = minPeriod;

    if (maxShift <= minShift) {
        return -1;
    }

    // 3. Autocorrelación optimizada sumando sobre ventana fija (máximo 512 muestras)
    const correlations = new Float32Array(maxShift + 1);
    
    for (let k = 0; k <= maxShift; k++) {
        let sum = 0;
        const limit = Math.min(512, SIZE - k);
        for (let i = 0; i < limit; i++) {
            sum += buffer[i] * buffer[i + k];
        }
        correlations[k] = sum;
    }

    // Normalizar la autocorrelación para independizarla del volumen de la señal
    const r0 = correlations[0];
    if (r0 < 0.0001) {
        return -1;
    }
    for (let k = 0; k <= maxShift; k++) {
        correlations[k] = correlations[k] / r0;
    }

    // Buscar el primer mínimo local o cruce por cero para ignorar el pico inicial (lag=0)
    let d = 0;
    while (d < maxShift && correlations[d] > correlations[d + 1]) {
        d++;
    }

    if (d >= maxShift) {
        return -1;
    }

    // Buscar el pico máximo en el rango restante
    let maxval = -1;
    let maxpos = -1;
    for (let i = d; i <= maxShift; i++) {
        if (correlations[i] > maxval) {
            maxval = correlations[i];
            maxpos = i;
        }
    }

    let T0 = maxpos;

    // Validar prominencia y rango del periodo detectado (usando umbral relativo de 0.35)
    if (T0 < minShift || T0 > maxShift || correlations[T0] < 0.35) {
        return -1;
    }

    // 4. Interpolación Parabólica para precisión sub-muestra
    if (T0 > 0 && T0 < maxShift) {
        const x1 = correlations[T0 - 1];
        const x2 = correlations[T0];
        const x3 = correlations[T0 + 1];
        const a = (x1 + x3 - 2 * x2) / 2;
        const b = (x3 - x1) / 2;
        if (a !== 0) {
            T0 = T0 - b / (2 * a);
        }
    }

    return sampleRate / T0;
}

// Actualizar la interfaz del afinador con la frecuencia detectada
function updateTunerUI(freq) {
    let targetNote = '';
    let targetFreq = 0;
    let targetStringIndex = -1;

    const instConfig = INSTRUMENTS[currentInstrumentKey];

    if (currentInstrumentKey === 'chromatic') {
        // En modo cromático, calculamos el objetivo exacto al vuelo
        const target = getChromaticTarget(freq);
        targetNote = target.fullName;
        targetFreq = target.freq;
    } else {
        // En modo instrumento, buscamos la cuerda objetivo más cercana
        const strings = instConfig.strings;
        let minDiff = Infinity;
        
        strings.forEach((str, index) => {
            const diff = Math.abs(freq - str.freq);
            if (diff < minDiff) {
                minDiff = diff;
                targetStringIndex = index;
            }
        });

        if (targetStringIndex !== -1) {
            const closestString = strings[targetStringIndex];
            targetNote = `${translateNoteName(closestString.note)}${closestString.octave}`;
            targetFreq = closestString.freq;

            // Resaltar la cuerda activa en el visualizador
            const cards = document.querySelectorAll('.string-card');
            cards.forEach((card, idx) => {
                if (idx === targetStringIndex) {
                    card.classList.add('active');
                } else {
                    card.classList.remove('active');
                }
            });
        }
    }

    // Calcular desviación en cents (fórmula logarítmica)
    // 1200 * log2(f_detectada / f_objetivo)
    const cents = 1200 * Math.log2(freq / targetFreq);

    // Mapeo físico: -50 cents a +50 cents mapeados de -45 a +45 grados
    // Limitado a un rango máximo de -50 a +50 para la aguja
    const clampedCents = Math.max(-50, Math.min(50, cents));
    const rotationAngle = clampedCents * 0.9; // 50 * 0.9 = 45 grados

    // Determinar si está en el rango de tolerancia aceptable para el oído humano
    const isInTune = Math.abs(cents) <= TUNING_TOLERANCE;

    // Aplicar estado visual de afinación
    if (isInTune) {
        document.body.classList.add('in-tune');
        centsLabelEl.textContent = 'Afinado';
    } else {
        document.body.classList.remove('in-tune');
        if (cents < 0) {
            centsLabelEl.textContent = 'Falta tensión (Bajo)';
        } else {
            centsLabelEl.textContent = 'Sobra tensión (Alto)';
        }
    }

    // Mover la aguja (se anima fluidamente por CSS transition)
    needleGroup.style.transform = `rotate(${rotationAngle}deg)`;

    // Actualizar paneles de datos numéricos
    detectedNoteEl.textContent = targetNote;
    detectedFreqEl.innerHTML = `${freq.toFixed(1)} <span class="unit">Hz</span>`;
    targetFreqEl.innerHTML = `${targetFreq.toFixed(1)} <span class="unit">Hz</span>`;
    
    const sign = cents >= 0 ? '+' : '';
    centsDeviationEl.innerHTML = `${sign}${Math.round(cents)} <span class="unit">cents</span>`;
}

// Reproducir tono de referencia usando sintetizador Web Audio API
function playReferenceTone(frequency, stringIndex) {
    // Si ya está sonando esta misma cuerda, la apagamos
    if (activeReferenceStringIndex === stringIndex) {
        stopReferenceTone();
        return;
    }

    // Apagar cualquier sonido de referencia previo
    stopReferenceTone();
    
    // Si el afinador está activo (micrófono), lo pausamos temporalmente para evitar realimentación
    if (isTuning) {
        stopTuning();
    }

    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioContext = new AudioContextClass();
        
        referenceOscillator = audioContext.createOscillator();
        referenceGain = audioContext.createGain();

        // Usar onda de triángulo para un tono más suave parecido a un diapasón/instrumento
        referenceOscillator.type = 'triangle';
        referenceOscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);

        // Control de volumen suave para evitar golpes de sonido
        referenceGain.gain.setValueAtTime(0, audioContext.currentTime);
        referenceGain.gain.linearRampToValueAtTime(0.3, audioContext.currentTime + 0.1); // fade in

        // Conectar a salida
        referenceOscillator.connect(referenceGain);
        referenceGain.connect(audioContext.destination);

        // Guardar estado
        activeReferenceStringIndex = stringIndex;

        // Resaltar visualmente la cuerda seleccionada
        const cards = document.querySelectorAll('.string-card');
        cards.forEach((card, idx) => {
            if (idx === stringIndex) {
                card.classList.add('active');
                card.classList.add('playing-tone'); // Se puede animar con CSS
            } else {
                card.classList.remove('active');
                card.classList.remove('playing-tone');
            }
        });

        referenceOscillator.start();
        statusMessageEl.textContent = `Reproduciendo tono de referencia para la cuerda ${stringIndex + 1} (${frequency.toFixed(1)} Hz)`;

    } catch (e) {
        console.error('Error al reproducir tono de referencia:', e);
    }
}

// Apagar el tono de referencia
function stopReferenceTone() {
    if (referenceOscillator) {
        try {
            // Fade out suave
            const currentGain = referenceGain.gain.value;
            referenceGain.gain.setValueAtTime(currentGain, audioContext.currentTime);
            referenceGain.gain.linearRampToValueAtTime(0, audioContext.currentTime + 0.15);
            
            const osc = referenceOscillator;
            setTimeout(() => {
                try {
                    osc.stop();
                    osc.disconnect();
                } catch(e){}
            }, 200);
        } catch (e) {}
        
        referenceOscillator = null;
        referenceGain = null;
    }

    activeReferenceStringIndex = null;
    
    // Remover clases de reproducción
    const cards = document.querySelectorAll('.string-card');
    cards.forEach(card => {
        card.classList.remove('playing-tone');
        card.classList.remove('active');
    });

    if (!isTuning) {
        statusMessageEl.textContent = 'Afinador inactivo. Haz clic en Iniciar.';
    }
}
