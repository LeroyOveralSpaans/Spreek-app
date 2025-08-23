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
    }

    bindEvents() {
        // Level dropdown
        this.levelDropdown.addEventListener('change', () => this.changeLevel());

        // Begin chat button
        this.beginChatBtn.addEventListener('click', () => this.activateChat());

        // Microphone events
        this.micBtn.addEventListener('mousedown', (e) => this.startRecording(e));
        this.micBtn.addEventListener('mouseup', () => this.stopRecording());
        this.micBtn.addEventListener('mouseleave', () => this.stopRecording());
        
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
            this.addMessageToDOM(message.text, message.role);
        });
        
        this.scrollToBottom();
    }

    createGreetingMessage() {
        const greeting = `¡Hola! Soy ${this.currentTutor}. ¿Cómo estás hoy?`;
        this.addMessage(greeting, 'assistant');
        this.playTTS(greeting);
    }

    async activateChat() {
        try {
            // Request microphone permission
            await navigator.mediaDevices.getUserMedia({ audio: true });
            
            // Unlock audio
            await this.unlockAudio();
            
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
            this.showError('Er ging iets mis bij het activeren van de chat. Probeer het opnieuw.');
        }
    }

    async startRecording(e) {
        if (this.isRecording || !this.chatActivated) return;
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            this.mediaRecorder = new MediaRecorder(stream);
            this.audioChunks = [];
            
            this.mediaRecorder.ondataavailable = (event) => {
                this.audioChunks.push(event.data);
            };
            
            this.mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder.mimeType });
                await this.processAudio(audioBlob);
                stream.getTracks().forEach(track => track.stop());
            };
            
            this.mediaRecorder.start();
            this.isRecording = true;
            this.recordingSeconds = 0;
            this.micBtn.classList.add('recording');
            this.timer.style.display = 'flex';
            this.timer.textContent = '00';
            
            this.recordingTimer = setInterval(() => {
                this.recordingSeconds++;
                this.timer.textContent = this.recordingSeconds.toString().padStart(2, '0');
            }, 1000);
            
        } catch (error) {
            console.error('Error accessing microphone:', error);
            this.showError('Er ging iets mis bij het toegang tot de microfoon. Controleer de permissies.');
        }
    }

    stopRecording() {
        if (!this.isRecording) return;
        
        this.isRecording = false;
        this.micBtn.classList.remove('recording');
        this.timer.style.display = 'none';
        
        if (this.recordingTimer) {
            clearInterval(this.recordingTimer);
            this.recordingTimer = null;
        }
        
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
            this.mediaRecorder.stop();
        }
    }

    async processAudio(audioBlob) {
        try {
            const formData = new FormData();
            formData.append('audio', audioBlob);
            
            const response = await fetch('/api/transcribe', {
                method: 'POST',
                body: formData
            });
            
            if (!response.ok) {
                throw new Error('Transcription failed');
            }
            
            const result = await response.json();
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
                this.addMessage(result.reply, 'assistant');
                await this.playTTS(result.reply);
            }
            
        } catch (error) {
            console.error('Error getting chat response:', error);
            this.showError('Er is een fout opgetreden bij het ophalen van het antwoord.');
        }
    }

    async playTTS(text) {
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
            
        } catch (error) {
            console.error('Error playing TTS:', error);
            this.showError('Afspelen is mislukt. Tik op "Begin chat" en probeer opnieuw.');
        }
    }

    addMessage(text, role) {
        // Add to chat history
        this.chatHistories[this.currentLevel].push({ role, text });
        this.saveChatHistory(this.currentLevel);
        
        // Add to DOM
        this.addMessageToDOM(text, role);
        this.scrollToBottom();
    }

    addMessageToDOM(text, role) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${role === 'user' ? 'student' : 'tutor'}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = text;
        
        // Add replay button for assistant messages
        if (role === 'assistant') {
            const replayBtn = document.createElement('button');
            replayBtn.className = 'replay-btn';
            replayBtn.innerHTML = '🔊';
            replayBtn.title = 'Herhaal bericht';
            replayBtn.addEventListener('click', () => this.playTTS(text));
            contentDiv.appendChild(replayBtn);
        }
        
        messageDiv.appendChild(contentDiv);
        this.chatArea.appendChild(messageDiv);
    }

    scrollToBottom() {
        this.chatArea.scrollTop = this.chatArea.scrollHeight;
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

