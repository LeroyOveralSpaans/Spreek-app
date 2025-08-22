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
        
        this.initializeElements();
        this.bindEvents();
        this.initializeAudio();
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
        this.tutorName = document.getElementById('tutorName');
        this.levelBtns = document.querySelectorAll('.level-btn');
    }

    bindEvents() {
        // Level selector
        this.levelBtns.forEach(btn => {
            btn.addEventListener('click', () => this.changeLevel(btn));
        });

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

    changeLevel(btn) {
        this.levelBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        
        this.currentLevel = btn.dataset.level;
        this.currentTutor = btn.dataset.tutor;
        this.tutorName.textContent = this.currentTutor;
        
        // Add welcome message for new level
        this.addMessage(`¡Hola! Soy ${this.currentTutor}. ¿Cómo estás hoy?`, 'tutor');
    }

    async startRecording(e) {
        if (this.isRecording) return;
        
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            this.mediaRecorder = new MediaRecorder(stream);
            this.audioChunks = [];
            
            this.mediaRecorder.ondataavailable = (event) => {
                this.audioChunks.push(event.data);
            };
            
            this.mediaRecorder.onstop = async () => {
                const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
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
            alert('Please allow microphone access to use voice input.');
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
                this.addMessage(result.text, 'student');
                await this.getChatResponse(result.text);
            }
            
        } catch (error) {
            console.error('Error processing audio:', error);
            this.addMessage('Lo siento, no pude entender el audio. ¿Puedes repetir?', 'tutor');
        }
    }

    async sendTextMessage() {
        const text = this.textInput.value.trim();
        if (!text) return;
        
        this.addMessage(text, 'student');
        this.textInput.value = '';
        
        await this.getChatResponse(text);
    }

    async getChatResponse(text) {
        try {
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    level: this.currentLevel,
                    text: text
                })
            });
            
            if (!response.ok) {
                throw new Error('Chat request failed');
            }
            
            const result = await response.json();
            if (result.reply) {
                this.addMessage(result.reply, 'tutor');
                await this.playTTS(result.reply);
            }
            
        } catch (error) {
            console.error('Error getting chat response:', error);
            this.addMessage('Lo siento, hay un problema técnico. ¿Puedes intentar de nuevo?', 'tutor');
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
        }
    }

    addMessage(text, sender) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${sender}`;
        
        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.textContent = text;
        
        messageDiv.appendChild(contentDiv);
        this.chatArea.appendChild(messageDiv);
        
        // Scroll to bottom
        this.chatArea.scrollTop = this.chatArea.scrollHeight;
    }

    initializeAudio() {
        // Create singleton AudioContext
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        // Create silent buffer for unlock
        const buffer = this.audioContext.createBuffer(1, this.audioContext.sampleRate * 0.05, this.audioContext.sampleRate);
        this.silentBuffer = buffer;
        
        // Unlock audio on first user interaction
        const unlockHandler = () => {
            this.unlockAudio();
            document.removeEventListener('click', unlockHandler);
            document.removeEventListener('touchstart', unlockHandler);
        };
        
        document.addEventListener('click', unlockHandler);
        document.addEventListener('touchstart', unlockHandler);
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
