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
        this.lastTurnId = 0;
        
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

        // Microphone events - use non-passive handlers for better control
        this.micBtn.addEventListener('pointerdown', (e) => this.startRecording(e), { passive: false });
        this.micBtn.addEventListener('pointerup', () => this.stopRecording(), { passive: false });
        this.micBtn.addEventListener('pointercancel', () => this.stopRecording(), { passive: false });
        
        // Touch events for mobile
        this.micBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.startRecording(e);
        }, { passive: false });
        this.micBtn.addEventListener('touchend', (e) => {
            e.preventDefault();
            this.stopRecording();
        }, { passive: false });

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

    newTurnId() {
        return ++this.lastTurnId;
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

    async ensureMic() {
        if (this.audioStream && this.audioStream.active) {
            if (DEBUG) console.log('Reusing existing audio stream');
            return this.audioStream;
        }
        
        try {
            if (DEBUG) console.log('Requesting microphone permission');
            this.audioStream = await navigator.mediaDevices.getUserMedia({
                audio: { 
                    echoCancellation: true, 
                    noiseSuppression: true, 
                    autoGainControl: true 
                } 
            });
            
            if (DEBUG) console.log('Microphone permission granted, stream obtained');
            return this.audioStream;
        } catch (e) {
            console.error('Microphone permission denied:', e);
            this.showError('Toegang tot microfoon geweigerd. Sta de microfoon toe in je browserinstellingen om verder te gaan.');
            throw e;
        }
    }

    async safePlay(audioElement) {
        try {
            if (audioElement) {
                audioElement.currentTime = 0;
                await audioElement.play();
            }
        } catch (error) {
            // Silently ignore beep errors if files are missing
            if (DEBUG) console.log('Beep play failed (likely missing file):', error);
        }
    }

    async activateChat() {
        try {
            // Request microphone permission
            await this.ensureMic();
            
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
            // Error already shown by ensureMic if it's a permission issue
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
        if (this.isRecording) {
            if (DEBUG) console.log('Recording already in progress, ignoring start');
            return;
        }
        
        if (!this.chatActivated) {
            if (DEBUG) console.log('Chat not activated, ignoring recording start');
            return;
        }
        
        try {
            // Ensure we have a valid audio stream
            const stream = await this.ensureMic();
            if (!stream || !stream.active) {
                throw new Error('No valid audio stream available');
            }
            
            if (DEBUG) console.log('Stream active:', stream.active);
            
            // Play start beep
            await this.safePlay(this.startBeep);
            
            // Determine best MIME type
            let mime = 'audio/webm;codecs=opus';
            if (!MediaRecorder.isTypeSupported(mime)) {
                mime = MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '';
            }
            
            if (DEBUG) console.log('Chosen MIME type:', mime);
            
            if (!mime) {
                throw new Error('No supported audio format available');
            }
            
            this.mediaRecorder = new MediaRecorder(stream, { mimeType: mime });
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
                    
                    if (audioBlob.size === 0) {
                        this.showError('Opnemen is mislukt. Probeer het opnieuw.');
                        return;
                    }
                    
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
            this.resetRecordingState();
        }
    }

    async stopRecording() {
        if (!this.isRecording) {
            if (DEBUG) console.log('Stop recording called but not recording');
            return;
        }
        
        // Play stop beep
        await this.safePlay(this.stopBeep);
        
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

    resetRecordingState() {
        this.isRecording = false;
        this.micBtn.classList.remove('recording');
        this.timer.style.display = 'none';
        
        if (this.recordingTimer) {
            clearInterval(this.recordingTimer);
            this.recordingTimer = null;
        }
        
        this.audioChunks = [];
    }

    async processAudio(audioBlob) {
        try {
            // Determine filename by MIME type
            const mime = audioBlob.type;
            const filename = mime.startsWith('audio/webm') ? 'recording.webm'
                          : mime.startsWith('audio/mp4')  ? 'recording.mp4'
                                                          : 'recording.wav';
            
            if (DEBUG) console.log('Processing audio:', { filename, mimeType: mime, size: audioBlob.size });
            
            // Convert to raw bytes
            const arrayBuffer = await audioBlob.arrayBuffer();
            
            // Send raw bytes to server
            const response = await fetch('/api/transcribe', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/octet-stream',
                    'X-Filename': filename,
                    'X-Mime': mime || 'application/octet-stream'
                },
                body: arrayBuffer
            });
            
            if (DEBUG) console.log('Transcribe POST status:', response.status);
            
            if (!response.ok) {
                throw new Error('transcribe-failed');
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
        const turnId = this.newTurnId();
        const messageId = this.generateMessageId();
        
        // Create single message container
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message tutor fade-in';
        messageDiv.dataset.messageId = messageId;
        messageDiv.dataset.turnId = String(turnId);
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        
        const textDiv = document.createElement('div');
        textDiv.className = 'message-text';
        textDiv.textContent = '';
        
        // Add replay button
        const replayBtn = document.createElement('button');
        replayBtn.className = 'replay-btn';
        replayBtn.innerHTML = '🔊';
        replayBtn.title = 'Herhaal bericht';
        replayBtn.addEventListener('click', () => this.playTTS(fullText, turnId));
        contentDiv.appendChild(replayBtn);
        
        contentDiv.appendChild(textDiv);
        messageDiv.appendChild(contentDiv);
        this.chatArea.appendChild(messageDiv);
        
        // Start streaming text into the same bubble
        this.typeStream(fullText, (chunk) => {
            this.renderAssistantOnce(turnId, messageDiv, chunk);
            this.scrollToBottom();
        }, () => {
            // Streaming complete - add to history and play TTS once
            this.addMessage(fullText, 'assistant', messageId);
            this.playTTS(fullText, turnId);
        });
    }

    renderAssistantOnce(turnId, bubbleEl, textChunk) {
        if (!bubbleEl.dataset.turnId) {
            bubbleEl.dataset.turnId = String(turnId);
        }
        
        // Append chunk into same bubble; never create another bubble in this turn
        const textDiv = bubbleEl.querySelector('.message-text');
        if (textDiv) {
            textDiv.textContent = textChunk;
        }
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

    async playTTS(text, turnId) {
        // Prevent duplicate TTS for the same turn
        if (this.playedMessageIds.has(turnId)) {
            if (DEBUG) console.log('TTS blocked - already played for turn:', turnId);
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
            
            // Mark turn as played
            this.playedMessageIds.add(turnId);
            if (DEBUG) console.log('TTS enqueued for turn:', turnId);
            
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
            const turnId = this.newTurnId();
            replayBtn.addEventListener('click', () => this.playTTS(text, turnId));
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

