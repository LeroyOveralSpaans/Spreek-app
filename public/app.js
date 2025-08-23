// app.js — main UI wiring with new modular system

class SpanishLearningApp {
    constructor() {
        this.currentLevel = 'A1';
        this.currentTutor = 'Lucía';
        this.chatActivated = false;
        this.tutorNames = {
            'A1': 'Lucía',
            'A2': 'María', 
            'B2': 'Ana',
            'C1': 'Isabel'
        };
        
        this.initializeElements();
        this.bindEvents();
        this.loadChatHistories();
        this.updateTutorName();
        
        // Install trace overlay for debugging
        window.installTrace();
    }

    initializeElements() {
        this.chatArea = document.getElementById('chatArea');
        this.micBtn = document.getElementById('micBtn');
        this.timer = document.getElementById('timer');
        this.textInput = document.getElementById('textInput');
        this.sendBtn = document.getElementById('sendBtn');
        this.levelDropdown = document.getElementById('levelDropdown');
        this.beginChatBtn = document.getElementById('beginChatBtn');
        this.beginChatContainer = document.getElementById('beginChatContainer');
        this.bottomBar = document.getElementById('bottomBar');
        this.resetChatBtn = document.getElementById('resetChatBtn');
    }

    bindEvents() {
        // Level dropdown
        this.levelDropdown.addEventListener('change', () => this.changeLevel());

        // Begin chat button
        this.beginChatBtn.addEventListener('click', () => this.activateChat());

        // Reset chat button
        this.resetChatBtn.addEventListener('click', () => this.resetCurrentLevel());

        // Microphone events - use the new mic module
        this.micBtn.addEventListener('mousedown', () => window.startRecording());
        this.micBtn.addEventListener('mouseup', () => window.stopRecording());
        this.micBtn.addEventListener('touchstart', (e) => {
            e.preventDefault();
            window.startRecording();
        }, { passive: false });
        this.micBtn.addEventListener('touchend', (e) => {
            e.preventDefault();
            window.stopRecording();
        }, { passive: false });

        // Text input
        this.textInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.sendTextMessage();
            }
        });
        this.sendBtn.addEventListener('click', () => this.sendTextMessage());

        // Watch for message changes and update UI
        this.setupMessageWatcher();
    }

    setupMessageWatcher() {
        // Watch for changes to the messages array and update UI
        const originalPush = Array.prototype.push;
        const self = this;
        Array.prototype.push = function(...args) {
            const result = originalPush.apply(this, args);
            if (this === window.messages) {
                // Update UI when new messages are added
                setTimeout(() => self.updateUIFromMessages(), 0);
            }
            return result;
        };
    }

    updateUIFromMessages() {
        // Clear chat area and rebuild from messages
        this.chatArea.innerHTML = '';
        
        window.messages.forEach(message => {
            this.addMessageToDOM(message.content, message.role, message.id);
        });
        
        this.scrollToBottom();
    }

    loadChatHistories() {
        // For now, just initialize empty - we'll implement level switching later
        window.messages = [];
    }

    changeLevel() {
        this.currentLevel = this.levelDropdown.value;
        this.currentTutor = this.tutorNames[this.currentLevel];
        this.updateTutorName();
        
        // Clear messages for new level
        window.messages = [];
        this.updateUIFromMessages();
        
        // Create greeting for new level
        this.createGreetingMessage();
    }

    updateTutorName() {
        const selectedOption = this.levelDropdown.options[this.levelDropdown.selectedIndex];
        const tutorName = this.currentTutor;
        
        const label = document.querySelector('.level-selector label');
        if (label) {
            label.textContent = `Kies je niveau: ${tutorName}`;
        }
    }

    createGreetingMessage() {
        const greeting = `¡Hola! Soy ${this.currentTutor}. ¿Cómo estás hoy?`;
        window.addMessage({ role: 'assistant', content: greeting });
        
        // Autoplay greeting if audio is unlocked
        if (window.canAutoplay()) {
            window.speak(greeting);
        }
    }

    resetCurrentLevel() {
        // Clear messages for current level
        window.messages = [];
        this.updateUIFromMessages();
        
        // Show reset confirmation
        this.showError('Chat is gewist voor dit niveau.');
        
        // Create greeting and autoplay it
        this.createGreetingMessage();
    }

    async activateChat() {
        // Show the chat UI first
        this.chatActivated = true;
        this.beginChatContainer.style.display = 'none';
        this.chatArea.style.display = 'block';
        this.bottomBar.style.display = 'block';

        try {
            await window.unlockAudio();
        } catch (e) {
            console.warn('Audio unlock failed:', e);
        }

        // Create greeting if no messages exist
        if (window.messages.length === 0) {
            this.createGreetingMessage();
        } else {
            this.updateUIFromMessages();
        }
    }

    async sendTextMessage() {
        const text = this.textInput.value.trim();
        if (!text || !this.chatActivated) return;
        
        // Add user message
        window.addMessage({ role: 'user', content: text });
        this.textInput.value = '';
        
        // Get assistant response
        await this.getChatResponse(text);
    }

    async getChatResponse(text) {
        try {
            window.dispatchEvent(new CustomEvent('trace', { detail: { phase: 'LLM_REQUEST' } }));
            
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ text: text })
            });
            
            if (!response.ok) {
                throw new Error('Chat request failed');
            }
            
            const result = await response.json();
            const assistant = (result.reply || '').trim();
            
            window.dispatchEvent(new CustomEvent('trace', { 
                detail: { phase: 'LLM_RESPONSE', text: assistant } 
            }));
            
            // Add assistant message (single source of truth)
            window.addMessage({ role: 'assistant', content: assistant });
            
            // Autoplay if audio is unlocked
            if (window.canAutoplay()) {
                window.speak(assistant);
            }
            
        } catch (error) {
            console.error('Error getting chat response:', error);
            window.dispatchEvent(new CustomEvent('trace', { 
                detail: { phase: 'PIPELINE_ERROR', error: String(error) } 
            }));
            this.showError('Er is een fout opgetreden bij het ophalen van het antwoord.');
        }
    }

    addMessageToDOM(text, role, messageId) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${role === 'user' ? 'student' : 'tutor'} fade-in`;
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
            replayBtn.addEventListener('click', () => window.speak(text));
            contentDiv.appendChild(replayBtn);
        }
        
        messageDiv.appendChild(contentDiv);
        this.chatArea.appendChild(messageDiv);
    }

    scrollToBottom() {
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
}



