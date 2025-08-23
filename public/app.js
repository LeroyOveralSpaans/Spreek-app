const DEBUG = true;

class SpanishLearningApp {
    constructor() {
        this.currentLevel = 'A1';
        this.currentTutor = 'Lucía';
        this.mediaRecorder = null;
        this.audioChunks = [];
        this.isRecording = false;
        this.recordingTimer = null;
        this.recordingSeconds = 0;
        this.audioContext = null;
        this.audioQueue = [];
        this.isPlaying = false;
        this.audioUnlocked = false;
        this.chatActivated = false;
        this.chatHistories = {};
        this.tutorNames = {
            'A1': 'Lucía',
            'A2': 'María', 
            'B2': 'Ana',
            'C1': 'Isabel'
        };
        this.audioStream = null;
        this.isStreaming = false;
        this.chatInFlight = false;
        this.playedMessageIds = new Set();
        this.messageIdCounter = 0;
        
        this.initializeElements();
        this.bindEvents();
        this.initializeAudio();
        this.loadChatHistories();
        this.updateTutorName();
    }

    initializeElements() {
        this.chatArea = document.getElementById('chatArea');
        this.micBtn = document.getElementById('micBtn');
        this.timer = document.getElementById('timer');
        this.textInput = document.getElementById('textInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.audioPlayer = document.getElementById('audioPlayer');
        this.audioOverlay = document.getElementById('audioOverlay');
        this.unlockAudioBtn = document.getElementById('unlockAudioBtn');
        this.levelDropdown = document.getElementById('levelDropdown');
        this.beginChatBtn = document.getElementById('beginChatBtn');
        this.beginChatContainer = document.getElementById('beginChatContainer');
        this.bottomBar = document.getElementById('bottomBar');
        this.resetChatBtn = document.getElementById('resetChatBtn');
        this.startBeep = document.getElementById('startBeep');
        this.stopBeep = document.getElementById('stopBeep');
    }

    bindEvents() {
        // Level dropdown
        this.levelDropdown.addEventListener('change', () => this.changeLevel());

        // Begin chat button
        this.beginChatBtn.addEventListener('click', () => this.activateChat());

        // Reset chat button
        this.resetChatBtn.addEventListener('click', () => this.resetCurrentLevel());

        // Microphone events - use pointer events for better cross-device support
        this.micBtn.addEventListener('pointerdown', (e) => this.startRecording(e));
        this.micBtn.addEventListener('pointerup', () => this.stopRecording());
        this.micBtn.addEventListener('pointercancel', () => this.stopRecording());
        
        // Touch events for mobile
        this.micBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.startRecording(e);
        });
        this.micBtn.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.stopRecording();
        });

        // Text input
        this.textInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendTextMessage();
            }
        });
        this.sendBtn.addEventListener('click', () => this.sendTextMessage());

        // Audio unlock
        this.unlockAudioBtn.addEventListener('click', () => this.unlockAudio());
        
        // Audio player events
        this.audioPlayer.addEventListener('ended', () => this.playNextInQueue());
        this.audioPlayer.addEventListener('error', () => this.playNextInQueue());
    }

    loadChatHistories() {
        // Load chat histories from localStorage
        ['A1', 'A2', 'B2', 'C1'].forEach(level => {
            const saved = localStorage.getItem(`chat_${level}`);
            this.chatHistories[level] = saved ? JSON.parse(saved) : [];
        });
    }

    saveChatHistory(level) {
        localStorage.setItem(`chat_${level}`, JSON.stringify(this.chatHistories[level]));
    }

    changeLevel() {
        this.currentLevel = this.levelDropdown.value;
        this.currentTutor = this.tutorNames[this.currentLevel];
        this.updateTutorName();
        
        // Render the chat history for this level
        this.renderChatHistory();
        
        // If this is the first time for this level, create greeting
        if (this.chatHistories[this.currentLevel].length === 0) {
            this.createGreetingMessage();
        }
    }

    updateTutorName() {
        // Update the level dropdown label to show current tutor
        const selectedOption = this.levelDropdown.options[this.levelDropdown.selectedIndex];
        const levelLabel = selectedOption.text;
        const tutorName = this.currentTutor;
        
        // Update the label in the header
        const label = document.querySelector('.level-selector label');
        if (label) {
            label.textContent = `Kies je niveau: ${tutorName}`;
        }
    }

    renderChatHistory() {
        this.chatArea.innerHTML = '';
        
        const history = this.chatHistories[this.currentLevel];
        history.forEach(message => {
            this.addMessageToDOM(message.text, message.role, message.messageId);
        });
        
        this.scrollToBottom();
    }

    createGreetingMessage() {
        const greeting = `¡Hola! Soy ${this.currentTutor}. ¿Cómo estás hoy?`;
        const messageId = this.generateMessageId();
        this.addMessage(greeting, 'assistant', messageId);
        this.playTTS(greeting, messageId);
    }

    generateMessageId() {
        return `msg_${Date.now()}_${++this.messageIdCounter}`;
    }

    resetCurrentLevel() {
        // Clear only the current level's history
        this.chatHistories[this.currentLevel] = [];
        this.saveChatHistory(this.currentLevel);
        
        // Clear the chat UI
        this.chatArea.innerHTML = '';
        
        // Show reset confirmation
        this.showError('Chat is gewist voor dit niveau.');
        
        // Create greeting and autoplay it
        this.createGreetingMessage();
    }

    async activateChat() {
        try {
            // Request microphone permission with enhanced audio settings
            this.audioStream = await navigator.mediaDevices.getUserMedia({ 
                audio: { 
                    echoCancellation: true, 
                    noiseSuppression: true, 
                    autoGainControl: true 
                } 
            });
            
            if (DEBUG) console.log('Microphone permission granted, stream obtained');
            
            // Unlock audio
            await this.unlockAudio();
            
            // Prewarm TTS
            await this.prewarmTTS();
            
            // Show chat interface
            this.chatActivated = true;
            this.beginChatContainer.style.display = 'none';
            this.chatArea.style.display = 'block';
            this.bottomBar.style.display = 'block';
            
            // Create greeting if no history exists
            if (this.chatHistories[this.currentLevel].length === 0) {
                this.createGreetingMessage();
            } else {
                this.renderChatHistory();
            }
            
        } catch (error) {
            console.error('Error activating chat:', error);
            if (error.name === 'NotAllowedError') {
                this.showError('Toegang tot microfoon geweigerd. Sta de microfoon toe in je browserinstellingen om verder te gaan.');
            } else {
                this.showError('Er ging iets mis bij het activeren van de chat. Probeer het opnieuw.');
            }
        }
    }

    async prewarmTTS() {
        try {
            const response = await fetch('/api/tts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ text: 'Hola.' })
            });
            
            if (response.ok) {
                const audioBlob = await response.blob();
                // Play silently to warm up
                const audioUrl = URL.createObjectURL(audioBlob);
                const tempAudio = new Audio(audioUrl);
                tempAudio.volume = 0;
                await tempAudio.play();
                setTimeout(() => {
                    URL.revokeObjectURL(audioUrl);
                }, 1000);
            }
        } catch (error) {
            console.error('TTS prewarm failed:', error);
        }
    }

    async startRecording(e) {
        if (this.isRecording || !this.chatActivated || !this.audioStream) {
            if (DEBUG) console.log('Recording blocked:', { isRecording: this.isRecording, chatActivated: this.chatActivated, hasStream: !!this.audioStream });
            return;
        }
        
        try {
            // Play start beep
            this.startBeep.currentTime = 0;
            await this.startBeep.play();
            
            // Determine best MIME type
            let mimeType = 'audio/webm;codecs=opus';
            if (!MediaRecorder.isTypeSupported(mimeType)) {
                mimeType = 'audio/mp4';
                if (!MediaRecorder.isTypeSupported(mimeType)) {
                    mimeType = '';
                }
            }
            
            if (DEBUG) console.log('Chosen MIME type:', mimeType);
            
            this.mediaRecorder = new MediaRecorder(this.audioStream, { mimeType });
            this.audioChunks = [];
            
            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    this.audioChunks.push(event.data);
                    if (DEBUG) console.log('Audio chunk received, size:', event.data.size);
                }
            };
            
            this.mediaRecorder.onstop = async () => {
                if (this.audioChunks.length > 0) {
                    const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder.mimeType });
                    if (DEBUG) console.log('Recording stopped, blob size:', audioBlob.size, 'bytes, chunks:', this.audioChunks.length);
                    await this.processAudio(audioBlob);
                }
            };
            
            this.mediaRecorder.start();
            this.isRecording = true;
            this.recordingSeconds = 0;
            this.micBtn.classList.add('recording');
            this.timer.style.display = 'flex';
            this.timer.textContent = '00';
            
            if (DEBUG) console.log('Recording started');
            
            this.recordingTimer = setInterval(() => {
                this.recordingSeconds++;
                this.timer.textContent = this.recordingSeconds.toString().padStart(2, '0');
            }, 1000);
            
        } catch (error) {
            console.error('Error starting recording:', error);
            this.showError('Opnemen is mislukt. Probeer het opnieuw.');
        }
    }

    async stopRecording() {
        if (!this.isRecording) {
            if (DEBUG) console.log('Stop recording called but not recording');
            return;
        }
        
        // Play stop beep
        this.stopBeep.currentTime = 0;
        await this.stopBeep.play();
        
        this.isRecording = false;
        this.micBtn.classList.remove('recording');
        this.timer.style.display = 'none';
        
        if (this.recordingTimer) {
            clearInterval(this.recordingTimer);
            this.recordingTimer = null;
        }
        
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            if (DEBUG) console.log('Stopping MediaRecorder');
            this.mediaRecorder.stop();
        }
    }

    async processAudio(audioBlob) {
        try {
            // Determine filename by MIME type
            let filename = 'recording.webm';
            if (audioBlob.type.includes('mp4')) {
                filename = 'recording.mp4';
            } else if (audioBlob.type.includes('wav')) {
                filename = 'recording.wav';
            }
            
            if (DEBUG) console.log('Processing audio:', { filename, mimeType: audioBlob.type, size: audioBlob.size });
            
            // Convert to raw bytes
            const arrayBuffer = await audioBlob.arrayBuffer();
            
            // Send raw bytes to server
            const response = await fetch('/api/transcribe', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/octet-stream',
                    'X-Filename': filename,
                    'X-Mime': audioBlob.type || 'application/octet-stream'
                },
                body: arrayBuffer
            });
            
            if (DEBUG) console.log('Transcribe POST status:', response.status);
            
            if (!response.ok) {
                throw new Error('Transcription failed');
            }
            
            const result = await response.json();
            if (DEBUG) console.log('Transcribe result:', result);
            
            if (result.text && result.text.trim()) {
                this.addMessage(result.text, 'user');
                await this.getChatResponse(result.text);
            }
            
        } catch (error) {
            console.error('Error processing audio:', error);
            this.showError('Er ging iets mis bij het omzetten van spraak naar tekst. Probeer het opnieuw.');
        }
    }

    async sendTextMessage() {
        const text = this.textInput.value.trim();
        if (!text || !this.chatActivated) return;
        
        this.addMessage(text, 'user');
        this.textInput.value = '';
        
        await this.getChatResponse(text);
    }

    async getChatResponse(text) {
        if (this.chatInFlight) {
            if (DEBUG) console.log('Chat request blocked - already in flight');
            return;
        }
        
        this.chatInFlight = true;
        
        try {
            // Get last 10 messages for this level
            const history = this.chatHistories[this.currentLevel];
            const recentMessages = history.slice(-10);
            
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    level: this.currentLevel,
                    messages: recentMessages,
                    text: text
                })
            });
            
            if (!response.ok) {
                throw new Error('Chat request failed');
            }
            
            const result = await response.json();
            if (result.reply) {
                // Create single assistant message with streaming
                this.createAssistantMessage(result.reply);
            }
            
        } catch (error) {
            console.error('Error getting chat response:', error);
            this.showError('Er is een fout opgetreden bij het ophalen van het antwoord.');
        } finally {
            this.chatInFlight = false;
        }
    }

    createAssistantMessage(fullText) {
        const messageId = this.generateMessageId();
        
        // Create single message container
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message tutor fade-in';
        messageDiv.dataset.messageId = messageId;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = '';
        
        // Add replay button
        const replayBtn = document.createElement('button');
        replayBtn.className = 'replay-btn';
        replayBtn.innerHTML = '🔊';
        replayBtn.title = 'Herhaal bericht';
        replayBtn.addEventListener('click', () => this.playTTS(fullText, messageId));
        contentDiv.appendChild(replayBtn);
        
        messageDiv.appendChild(contentDiv);
        this.chatArea.appendChild(messageDiv);
        
        // Start streaming text
        this.typeStream(fullText, (chunk) => {
            contentDiv.textContent = chunk;
            this.scrollToBottom();
        }, () => {
            // Streaming complete - add to history and play TTS once
            this.addMessage(fullText, 'assistant', messageId);
            this.playTTS(fullText, messageId);
        });
    }

    typeStream(text, onChunk, onComplete) {
        const words = text.split(' ');
        let currentIndex = 0;
        
        const streamNext = () => {
            if (currentIndex < words.length) {
                const chunk = words.slice(0, currentIndex + 1).join(' ');
                onChunk(chunk);
                currentIndex++;
                setTimeout(streamNext, 25); // 25ms delay between words
            } else {
                onComplete();
            }
        };
        
        streamNext();
    }

    async playTTS(text, messageId) {
        // Prevent duplicate TTS for the same message
        if (messageId && this.playedMessageIds.has(messageId)) {
            if (DEBUG) console.log('TTS blocked - already played for message:', messageId);
            return;
        }
        
        try {
            const response = await fetch('/api/tts', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ text: text })
            });
            
            if (!response.ok) {
                throw new Error('TTS request failed');
            }
            
            const audioBlob = await response.blob();
            this.enqueueAudio(audioBlob);
            
            // Mark message as played
            if (messageId) {
                this.playedMessageIds.add(messageId);
                if (DEBUG) console.log('TTS enqueued for message:', messageId);
            }
            
        } catch (error) {
            console.error('Error playing TTS:', error);
            this.showError('Afspelen is mislukt. Tik op "Begin chat" en probeer opnieuw.');
        }
    }

    addMessage(text, role, messageId = null) {
        const finalMessageId = messageId || this.generateMessageId();
        
        // Add to chat history
        this.chatHistories[this.currentLevel].push({ 
            role, 
            text, 
            messageId: finalMessageId 
        });
        this.saveChatHistory(this.currentLevel);
        
        // Add to DOM (only if not already streaming)
        if (!this.isStreaming || role === 'user') {
            this.addMessageToDOM(text, role, finalMessageId);
            this.scrollToBottom();
        }
    }

    addMessageToDOM(text, role, messageId) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${role === 'user' ? 'student' : 'tutor'}`;
        if (messageId) {
            messageDiv.dataset.messageId = messageId;
        }
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = text;
        
        // Add replay button for assistant messages
        if (role === 'assistant') {
            const replayBtn = document.createElement('button');
            replayBtn.className = 'replay-btn';
            replayBtn.innerHTML = '🔊';
            replayBtn.title = 'Herhaal bericht';
            replayBtn.addEventListener('click', () => this.playTTS(text, messageId));
            contentDiv.appendChild(replayBtn);
        }
        
        messageDiv.appendChild(contentDiv);
        this.chatArea.appendChild(messageDiv);
    }

    scrollToBottom() {
        // Smooth scroll to bottom
        this.chatArea.scrollTo({
            top: this.chatArea.scrollHeight,
            behavior: 'smooth'
        });
    }

    showError(message) {
        const toast = document.createElement('div');
        toast.className = 'error-toast';
        toast.textContent = message;
        document.body.appendChild(toast);
        
        setTimeout(() => {
            toast.remove();
        }, 5000);
    }

    initializeAudio() {
        // Create singleton AudioContext
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // Create silent buffer for unlock
        const buffer = this.audioContext.createBuffer(1, this.audioContext.sampleRate * 0.05, this.audioContext.sampleRate);
        this.silentBuffer = buffer;
    }

    async unlockAudio() {
        if (this.audioUnlocked) return;
        
        try {
            await this.audioContext.resume();
            
            // Play silent buffer
            const source = this.audioContext.createBufferSource();
            source.buffer = this.silentBuffer;
            source.connect(this.audioContext.destination);
            source.start();
            
            this.audioUnlocked = true;
            this.audioOverlay.style.display = 'none';
            
        } catch (error) {
            console.error('Error unlocking audio:', error);
        }
    }

    enqueueAudio(audioBlob) {
        this.audioQueue.push(audioBlob);
        
        if (!this.isPlaying) {
            this.playNextInQueue();
        }
    }

    async playNextInQueue() {
        if (this.audioQueue.length === 0) {
            this.isPlaying = false;
            return;
        }
        
        this.isPlaying = true;
        const audioBlob = this.audioQueue.shift();
        
        try {
            const audioUrl = URL.createObjectURL(audioBlob);
            this.audioPlayer.src = audioUrl;
            
            // Wait for audio to be ready
            await new Promise((resolve) => {
                const checkReady = () => {
                    if (this.audioPlayer.readyState >= 4) {
                        resolve();
                    } else {
                        this.audioPlayer.addEventListener('canplaythrough', resolve, { once: true });
                    }
                };
                checkReady();
            });
            
            // Small delay for clarity
            await new Promise(resolve => setTimeout(resolve, 120));
            
            // Try to play
            const playPromise = this.audioPlayer.play();
            
            if (playPromise !== undefined) {
                await playPromise;
            }
            
        } catch (error) {
            console.error('Error playing audio:', error);
            
            // Show unlock overlay if autoplay is blocked
            if (error.name === 'NotAllowedError' || error.name === 'AbortError') {
                this.audioOverlay.style.display = 'flex';
            }
            
            // Continue with next audio
            this.playNextInQueue();
        }
    }
}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new SpanishLearningApp();
});

