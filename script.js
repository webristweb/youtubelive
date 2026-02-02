class ShortsVideoGenerator {
    constructor() {
        this.canvas = document.getElementById('videoCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // YouTube Shorts dimensions (9:16 aspect ratio)
        this.width = 1080;
        this.height = 1920;
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        
        this.allQuotes = [];
        this.textBatches = [];
        this.currentBatchIndex = 0;
        this.currentQuoteIndex = 0;
        this.isPlaying = false;
        this.animationFrame = null;
        this.startTime = null;
        this.totalDuration = 10800000; // 3 hours default in milliseconds
        this.scrollSpeed = 50; // pixels per second
        this.scrollOffset = 0;
        this.recordedChunks = [];
        this.mediaRecorder = null;
        
        // Text display settings
        this.fontSize = 62;
        this.lineHeight = 92;
        this.padding = 100;
        this.maxTextWidth = this.width - (this.padding * 2);
        
        this.initializeElements();
        this.attachEventListeners();
    }
    
    initializeElements() {
        this.quotesInput = document.getElementById('quotesInput');
        this.channelNameInput = document.getElementById('channelName');
        this.totalHoursInput = document.getElementById('totalHours');
        this.bgThemeSelect = document.getElementById('bgTheme');
        this.fontStyleSelect = document.getElementById('fontStyle');
        this.bgImageUrlInput = document.getElementById('bgImageUrl');
        this.generateBtn = document.getElementById('generateBtn');
        this.previewSection = document.getElementById('previewSection');
        this.playBtn = document.getElementById('playBtn');
        this.pauseBtn = document.getElementById('pauseBtn');
        this.stopBtn = document.getElementById('stopBtn');
        this.downloadBtn = document.getElementById('downloadBtn');
        this.progressFill = document.getElementById('progressFill');
        this.progressText = document.getElementById('progressText');
        this.currentBatchSpan = document.getElementById('currentBatch');
        this.totalBatchesSpan = document.getElementById('totalBatches');
        this.totalQuotesSpan = document.getElementById('totalQuotes');
        this.totalDurationSpan = document.getElementById('totalDuration');
        this.statusSpan = document.getElementById('status');
        
        // Background image and channel name
        this.bgImage = null;
        this.bgImageLoaded = false;
        this.channelName = '';
    }
    
    attachEventListeners() {
        this.generateBtn.addEventListener('click', () => this.generateVideo());
        this.playBtn.addEventListener('click', () => this.play());
        this.pauseBtn.addEventListener('click', () => this.pause());
        this.stopBtn.addEventListener('click', () => this.stop());
        this.downloadBtn.addEventListener('click', () => this.downloadVideo());
    }
    
    generateVideo() {
        const quotesText = this.quotesInput.value.trim();
        if (!quotesText) {
            alert('Pehle quotes daalo!');
            return;
        }
        
        this.allQuotes = quotesText.split('\n').filter(q => q.trim());
        if (this.allQuotes.length === 0) {
            alert('Valid quotes daalo!');
            return;
        }
        
        // Get channel name
        this.channelName = this.channelNameInput.value.trim();
        
        // Get user settings
        const totalHours = parseFloat(this.totalHoursInput.value);
        
        // Total duration in milliseconds
        this.totalDuration = totalHours * 3600 * 1000;
        
        // Load background image if URL provided
        const imageUrl = this.bgImageUrlInput.value.trim();
        if (imageUrl) {
            this.loadBackgroundImage(imageUrl);
        } else {
            this.bgImageLoaded = false;
            this.bgImage = null;
        }
        
        // Create text batches
        this.createTextBatches();
        
        // Calculate automatic scroll speed based on content and duration
        const totalScrollHeight = this.calculateTotalScrollHeight();
        // Speed = distance / time (pixels per millisecond, then convert to pixels per second)
        this.scrollSpeed = (totalScrollHeight / this.totalDuration) * 1000;
        
        const hours = Math.floor(totalHours);
        const minutes = Math.floor((totalHours * 60) % 60);
        
        this.totalDurationSpan.textContent = `${hours}h ${minutes}m`;
        this.totalBatchesSpan.textContent = this.textBatches.length;
        this.totalQuotesSpan.textContent = this.allQuotes.length;
        this.previewSection.style.display = 'block';
        this.statusSpan.textContent = `Ready! ${this.allQuotes.length} quotes will scroll for ${totalHours} hours (Auto speed: ${this.scrollSpeed.toFixed(1)} px/s)`;
        
        this.currentBatchIndex = 0;
        this.currentQuoteIndex = 0;
        this.scrollOffset = 0;
        this.drawFrame(0);
    }
    
    loadBackgroundImage(url) {
        this.bgImage = new Image();
        this.bgImage.crossOrigin = 'anonymous';
        this.bgImage.onload = () => {
            this.bgImageLoaded = true;
            this.statusSpan.textContent = 'Background image loaded!';
            this.drawFrame(0);
        };
        this.bgImage.onerror = () => {
            this.bgImageLoaded = false;
            this.statusSpan.textContent = 'Image load failed, using default background';
        };
        this.bgImage.src = url;
    }
    
    createTextBatches() {
        this.textBatches = [];
        
        // Get selected font
        const fontFamily = this.getFontFamily();
        this.ctx.font = `600 ${this.fontSize}px ${fontFamily}`;
        
        // Calculate visible area with safe margins
        const safeTopMargin = 150; // Top safe area
        const safeBottomMargin = 150; // Bottom safe area
        const visibleHeight = this.height - safeTopMargin - safeBottomMargin;
        const maxLinesPerBatch = Math.floor(visibleHeight / this.lineHeight);
        
        let currentBatch = [];
        let currentLineCount = 0;
        
        this.allQuotes.forEach(quote => {
            // Word wrap each quote
            const wrappedLines = this.wrapText(quote, this.maxTextWidth);
            
            // Check if adding this quote exceeds the batch limit
            if (currentLineCount + wrappedLines.length + 1 > maxLinesPerBatch && currentBatch.length > 0) {
                this.textBatches.push(currentBatch);
                currentBatch = [];
                currentLineCount = 0;
            }
            
            currentBatch.push({
                original: quote,
                lines: wrappedLines
            });
            currentLineCount += wrappedLines.length + 1; // +1 for spacing between quotes
        });
        
        // Add remaining batch
        if (currentBatch.length > 0) {
            this.textBatches.push(currentBatch);
        }
    }
    
    wrapText(text, maxWidth) {
        const words = text.split(' ');
        const lines = [];
        let currentLine = '';
        
        // Get selected font
        const fontFamily = this.getFontFamily();
        
        // Set font for accurate measurement
        this.ctx.font = `600 ${this.fontSize}px ${fontFamily}`;
        
        words.forEach(word => {
            const testLine = currentLine + word + ' ';
            const metrics = this.ctx.measureText(testLine);
            
            if (metrics.width > maxWidth && currentLine !== '') {
                lines.push(currentLine.trim());
                currentLine = word + ' ';
            } else {
                currentLine = testLine;
            }
        });
        
        if (currentLine.trim()) {
            lines.push(currentLine.trim());
        }
        
        return lines;
    }
    
    play() {
        if (this.textBatches.length === 0) return;
        
        this.isPlaying = true;
        this.startTime = Date.now();
        this.statusSpan.textContent = 'Playing...';
        this.animate();
        
        // Start recording
        this.startRecording();
    }
    
    pause() {
        this.isPlaying = false;
        this.statusSpan.textContent = 'Paused';
        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
        }
    }
    
    stop() {
        this.isPlaying = false;
        this.currentBatchIndex = 0;
        this.currentQuoteIndex = 0;
        this.scrollOffset = 0;
        this.startTime = null;
        this.statusSpan.textContent = 'Stopped';
        this.progressFill.style.width = '0%';
        this.progressText.textContent = '0%';
        
        if (this.animationFrame) {
            cancelAnimationFrame(this.animationFrame);
        }
        
        // Stop recording
        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }
        
        this.drawFrame(0);
    }
    
    animate() {
        if (!this.isPlaying) return;
        
        const elapsed = Date.now() - this.startTime;
        
        // Loop the animation for total duration
        const loopedElapsed = elapsed % this.totalDuration;
        const progress = loopedElapsed / this.totalDuration;
        
        // Calculate scroll position based on elapsed time
        // Scroll through all quotes continuously
        const totalScrollHeight = this.calculateTotalScrollHeight();
        this.scrollOffset = (progress * totalScrollHeight);
        
        // Update UI
        const totalProgress = (elapsed / this.totalDuration) * 100;
        this.progressFill.style.width = `${Math.min(totalProgress, 100)}%`;
        this.progressText.textContent = `${Math.min(Math.floor(totalProgress), 100)}%`;
        
        // Update current batch display
        this.currentBatchSpan.textContent = Math.floor(progress * this.textBatches.length) + 1;
        
        // Draw frame
        this.drawFrame(progress);
        
        // Continue animation
        this.animationFrame = requestAnimationFrame(() => this.animate());
    }
    
    calculateTotalScrollHeight() {
        // Calculate total height of all quotes
        let totalHeight = 0;
        this.textBatches.forEach(batch => {
            batch.forEach(quoteObj => {
                totalHeight += quoteObj.lines.length * this.lineHeight;
                totalHeight += this.lineHeight * 0.6; // spacing between quotes
            });
        });
        return totalHeight + this.height; // Add screen height for smooth loop
    }
    
    drawFrame(progress) {
        const theme = this.bgThemeSelect.value;
        
        // Clear canvas
        this.ctx.clearRect(0, 0, this.width, this.height);
        
        // Draw background
        this.drawBackground(theme, progress);
        
        // Draw all quotes with scrolling
        this.drawAllQuotesScrolling();
        
        // Draw channel name (top right corner)
        if (this.channelName) {
            this.drawChannelName();
        }
    }
    
    drawChannelName() {
        this.ctx.save();
        
        const fontFamily = this.getFontFamily();
        const fontSize = 45;
        this.ctx.font = `700 ${fontSize}px ${fontFamily}`;
        this.ctx.textAlign = 'right';
        this.ctx.textBaseline = 'top';
        
        const padding = 40;
        const x = this.width - padding;
        const y = padding;
        
        // Background box for channel name
        const textWidth = this.ctx.measureText(this.channelName).width;
        const boxPadding = 20;
        const boxX = x - textWidth - boxPadding * 2;
        const boxY = y - 10;
        const boxWidth = textWidth + boxPadding * 2;
        const boxHeight = fontSize + 20;
        
        // Semi-transparent background
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        this.ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 10);
        this.ctx.fill();
        
        // Border
        this.ctx.strokeStyle = '#FFFFFF';
        this.ctx.lineWidth = 3;
        this.ctx.roundRect(boxX, boxY, boxWidth, boxHeight, 10);
        this.ctx.stroke();
        
        // Channel name text with outline
        this.ctx.strokeStyle = '#000000';
        this.ctx.lineWidth = 4;
        this.ctx.lineJoin = 'round';
        this.ctx.strokeText(this.channelName, x - boxPadding, y);
        
        // Main text - white
        this.ctx.fillStyle = '#FFFFFF';
        this.ctx.fillText(this.channelName, x - boxPadding, y);
        
        this.ctx.restore();
    }
    
    drawAllQuotesScrolling() {
        this.ctx.save();
        
        // Get selected font
        const fontFamily = this.getFontFamily();
        this.ctx.font = `600 ${this.fontSize}px ${fontFamily}`;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'top';
        
        // Start position (accounting for scroll)
        const safeTopMargin = 150;
        let yPosition = safeTopMargin - this.scrollOffset;
        
        // Draw all batches
        this.textBatches.forEach((batch, batchIndex) => {
            batch.forEach((quoteObj, quoteIndex) => {
                // Draw quote lines
                quoteObj.lines.forEach((line, lineIndex) => {
                    // Only draw if visible on screen
                    if (yPosition > -this.lineHeight * 2 && yPosition < this.height + this.lineHeight * 2) {
                        // Black outline
                        this.ctx.strokeStyle = '#000000';
                        this.ctx.lineWidth = 6;
                        this.ctx.lineJoin = 'round';
                        this.ctx.strokeText(line, this.width / 2, yPosition);
                        
                        // Shadow
                        this.ctx.shadowBlur = 8;
                        this.ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
                        this.ctx.shadowOffsetX = 2;
                        this.ctx.shadowOffsetY = 2;
                        
                        // Main text - Pure white
                        this.ctx.fillStyle = '#FFFFFF';
                        this.ctx.fillText(line, this.width / 2, yPosition);
                        
                        // Reset shadow
                        this.ctx.shadowBlur = 0;
                        this.ctx.shadowOffsetX = 0;
                        this.ctx.shadowOffsetY = 0;
                    }
                    
                    yPosition += this.lineHeight;
                });
                
                // Add spacing between quotes
                yPosition += this.lineHeight * 0.6;
            });
        });
        
        // Loop: Draw again from top if scrolled past end
        if (this.scrollOffset > 0) {
            yPosition = safeTopMargin - this.scrollOffset + this.calculateTotalScrollHeight();
            
            this.textBatches.forEach((batch) => {
                batch.forEach((quoteObj) => {
                    quoteObj.lines.forEach((line) => {
                        if (yPosition > -this.lineHeight * 2 && yPosition < this.height + this.lineHeight * 2) {
                            this.ctx.strokeStyle = '#000000';
                            this.ctx.lineWidth = 6;
                            this.ctx.lineJoin = 'round';
                            this.ctx.strokeText(line, this.width / 2, yPosition);
                            
                            this.ctx.shadowBlur = 8;
                            this.ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
                            this.ctx.shadowOffsetX = 2;
                            this.ctx.shadowOffsetY = 2;
                            
                            this.ctx.fillStyle = '#FFFFFF';
                            this.ctx.fillText(line, this.width / 2, yPosition);
                            
                            this.ctx.shadowBlur = 0;
                            this.ctx.shadowOffsetX = 0;
                            this.ctx.shadowOffsetY = 0;
                        }
                        yPosition += this.lineHeight;
                    });
                    yPosition += this.lineHeight * 0.6;
                });
            });
        }
        
        this.ctx.restore();
    }
    
    drawBackground(theme, progress) {
        if (theme === 'image' && this.bgImageLoaded && this.bgImage) {
            this.drawImageBackground();
        } else {
            switch(theme) {
                case 'red':
                    this.drawRedPower(progress);
                    break;
                case 'redgradient':
                    this.drawRedGradient(progress);
                    break;
                case 'darkred':
                    this.drawDarkRedEnergy(progress);
                    break;
                default:
                    this.drawRedPower(progress);
                    break;
            }
        }
    }
    
    drawRedPower(progress) {
        // Ultra vibrant red background with animated elements
        const time = Date.now() * 0.001;
        
        // Base vibrant red gradient
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, '#ff1744');
        gradient.addColorStop(0.5, '#f50057');
        gradient.addColorStop(1, '#d50000');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Animated radial glow for extra attention
        const glowX = this.width / 2 + Math.sin(time * 0.5) * 200;
        const glowY = this.height / 2 + Math.cos(time * 0.3) * 300;
        
        const glowGradient = this.ctx.createRadialGradient(
            glowX, glowY, 0,
            glowX, glowY, 600
        );
        glowGradient.addColorStop(0, 'rgba(255, 50, 100, 0.3)');
        glowGradient.addColorStop(0.5, 'rgba(255, 0, 50, 0.15)');
        glowGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
        
        this.ctx.fillStyle = glowGradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Subtle vignette for depth
        const vignette = this.ctx.createRadialGradient(
            this.width / 2, this.height / 2, this.width * 0.3,
            this.width / 2, this.height / 2, this.width * 0.8
        );
        vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vignette.addColorStop(1, 'rgba(0, 0, 0, 0.3)');
        
        this.ctx.fillStyle = vignette;
        this.ctx.fillRect(0, 0, this.width, this.height);
    }
    
    drawRedGradient(progress) {
        // Smooth animated red gradient
        const time = Date.now() * 0.001;
        const angle = time * 0.2;
        
        const x1 = this.width / 2 + Math.cos(angle) * this.width;
        const y1 = this.height / 2 + Math.sin(angle) * this.height;
        const x2 = this.width / 2 - Math.cos(angle) * this.width;
        const y2 = this.height / 2 - Math.sin(angle) * this.height;
        
        const gradient = this.ctx.createLinearGradient(x1, y1, x2, y2);
        gradient.addColorStop(0, '#e53935');
        gradient.addColorStop(0.5, '#c62828');
        gradient.addColorStop(1, '#b71c1c');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
    }
    
    drawDarkRedEnergy(progress) {
        // Dark powerful red with energy pulses
        const time = Date.now() * 0.001;
        
        // Base dark red
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, '#8b0000');
        gradient.addColorStop(0.5, '#a00000');
        gradient.addColorStop(1, '#8b0000');
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Pulsing energy circles
        for (let i = 0; i < 3; i++) {
            const pulse = Math.sin(time * 2 + i * 2) * 0.5 + 0.5;
            const size = 400 + pulse * 200;
            
            const x = this.width / 2 + Math.sin(time + i * 2) * 300;
            const y = this.height / 2 + Math.cos(time * 0.7 + i * 2) * 400;
            
            const energyGradient = this.ctx.createRadialGradient(x, y, 0, x, y, size);
            energyGradient.addColorStop(0, `rgba(200, 0, 0, ${0.2 * pulse})`);
            energyGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
            
            this.ctx.fillStyle = energyGradient;
            this.ctx.fillRect(0, 0, this.width, this.height);
        }
    }
    
    drawSmoothGradient(progress) {
        const time = Date.now() * 0.001;
        const hue = (time * 20) % 360;
        
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, `hsl(${hue}, 70%, 45%)`);
        gradient.addColorStop(0.5, `hsl(${(hue + 40) % 360}, 70%, 40%)`);
        gradient.addColorStop(1, `hsl(${(hue + 80) % 360}, 70%, 35%)`);
        
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
    }
    
    drawMinimalWaves(progress) {
        const time = Date.now() * 0.001;
        
        // Base gradient
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, '#4158D0');
        gradient.addColorStop(0.5, '#C850C0');
        gradient.addColorStop(1, '#FFCC70');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Subtle waves
        for (let i = 0; i < 3; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, this.height);
            
            for (let x = 0; x <= this.width; x += 20) {
                const y = Math.sin((x / 150) + time + i * 2) * 80 + this.height - 200 - (i * 150);
                this.ctx.lineTo(x, y);
            }
            
            this.ctx.lineTo(this.width, this.height);
            this.ctx.lineTo(0, this.height);
            this.ctx.closePath();
            
            this.ctx.fillStyle = `rgba(255, 255, 255, ${0.08 - i * 0.02})`;
            this.ctx.fill();
        }
    }
    
    drawSoftParticles(progress) {
        // Soft gradient background
        const gradient = this.ctx.createLinearGradient(0, 0, this.width, this.height);
        gradient.addColorStop(0, '#667eea');
        gradient.addColorStop(1, '#764ba2');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        const time = Date.now() * 0.001;
        
        // Soft floating particles
        for (let i = 0; i < 30; i++) {
            const x = (Math.sin(time * 0.5 + i) * 300 + this.width / 2);
            const y = (Math.cos(time * 0.3 + i * 0.5) * 500 + this.height / 2);
            const size = Math.sin(time + i) * 8 + 15;
            
            const particleGradient = this.ctx.createRadialGradient(x, y, 0, x, y, size);
            particleGradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
            particleGradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
            
            this.ctx.fillStyle = particleGradient;
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }
    
    drawCleanBlur(progress) {
        const time = Date.now() * 0.001;
        
        // Base color
        this.ctx.fillStyle = '#1a1a2e';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Soft blurred circles
        for (let i = 0; i < 4; i++) {
            const x = (Math.sin(time * 0.3 + i * 1.5) * 200 + this.width / 2);
            const y = (Math.cos(time * 0.2 + i * 1.2) * 300 + this.height / 2);
            const size = 400 + Math.sin(time + i) * 100;
            
            const hue = (time * 30 + i * 90) % 360;
            const blurGradient = this.ctx.createRadialGradient(x, y, 0, x, y, size);
            blurGradient.addColorStop(0, `hsla(${hue}, 70%, 50%, 0.3)`);
            blurGradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
            
            this.ctx.fillStyle = blurGradient;
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fill();
        }
    }
    
    drawModernMinimal(progress) {
        const time = Date.now() * 0.001;
        
        // Clean gradient
        const gradient = this.ctx.createLinearGradient(0, 0, this.width, this.height);
        gradient.addColorStop(0, '#0f2027');
        gradient.addColorStop(0.5, '#203a43');
        gradient.addColorStop(1, '#2c5364');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Subtle geometric shapes
        this.ctx.save();
        this.ctx.translate(this.width / 2, this.height / 2);
        this.ctx.rotate(time * 0.1);
        
        for (let i = 0; i < 3; i++) {
            const size = 300 + i * 150;
            this.ctx.strokeStyle = `rgba(255, 255, 255, ${0.05 - i * 0.01})`;
            this.ctx.lineWidth = 2;
            this.ctx.strokeRect(-size/2, -size/2, size, size);
        }
        
        this.ctx.restore();
    }
    
    drawParticlesBackground(progress) {
        const gradient = this.ctx.createRadialGradient(
            this.width/2, this.height/2, 0,
            this.width/2, this.height/2, this.width
        );
        gradient.addColorStop(0, '#1a1a2e');
        gradient.addColorStop(1, '#0f0f1e');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Draw particles
        for (let i = 0; i < 50; i++) {
            const x = (Math.sin(progress * Math.PI * 2 + i) * 300 + this.width / 2);
            const y = (Math.cos(progress * Math.PI * 2 + i * 0.5) * 500 + this.height / 2);
            const size = Math.sin(progress * Math.PI * 4 + i) * 5 + 10;
            
            this.ctx.beginPath();
            this.ctx.arc(x, y, size, 0, Math.PI * 2);
            this.ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + Math.sin(progress * Math.PI * 2 + i) * 0.3})`;
            this.ctx.fill();
        }
    }
    
    drawWavesBackground(progress) {
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.height);
        gradient.addColorStop(0, '#667eea');
        gradient.addColorStop(1, '#764ba2');
        this.ctx.fillStyle = gradient;
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Draw waves
        for (let i = 0; i < 3; i++) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, this.height / 2);
            
            for (let x = 0; x <= this.width; x += 10) {
                const y = Math.sin((x / 100) + (progress * Math.PI * 2) + i) * 100 + this.height / 2 + i * 200;
                this.ctx.lineTo(x, y);
            }
            
            this.ctx.lineTo(this.width, this.height);
            this.ctx.lineTo(0, this.height);
            this.ctx.closePath();
            
            this.ctx.fillStyle = `rgba(255, 255, 255, ${0.1 - i * 0.03})`;
            this.ctx.fill();
        }
    }
    
    drawGeometricBackground(progress) {
        this.ctx.fillStyle = '#2d3436';
        this.ctx.fillRect(0, 0, this.width, this.height);
        
        // Draw rotating geometric shapes
        const centerX = this.width / 2;
        const centerY = this.height / 2;
        
        for (let i = 0; i < 5; i++) {
            this.ctx.save();
            this.ctx.translate(centerX, centerY);
            this.ctx.rotate((progress * Math.PI * 2) + (i * Math.PI / 5));
            
            const size = 200 + i * 100;
            this.ctx.strokeStyle = `rgba(255, 255, 255, ${0.2 - i * 0.03})`;
            this.ctx.lineWidth = 3;
            this.ctx.strokeRect(-size/2, -size/2, size, size);
            
            this.ctx.restore();
        }
    }
    
    drawTextBatch(batch, progress) {
        this.ctx.save();
        
        // Fade in/out effect at start and end
        let alpha = 1;
        if (progress < 0.05) {
            alpha = progress / 0.05;
        } else if (progress > 0.95) {
            alpha = (1 - progress) / 0.05;
        }
        this.ctx.globalAlpha = alpha;
        
        // Get selected font
        const fontFamily = this.getFontFamily();
        
        // Set text properties - Normal weight
        this.ctx.font = `600 ${this.fontSize}px ${fontFamily}`;
        this.ctx.textAlign = 'left';
        this.ctx.textBaseline = 'top';
        
        // Start from safe top margin
        const safeTopMargin = 150;
        let yPosition = safeTopMargin - this.scrollOffset;
        
        // Draw each quote in the batch
        batch.forEach((quoteObj, quoteIndex) => {
            // Draw quote lines
            quoteObj.lines.forEach((line, lineIndex) => {
                // Only draw if visible on screen
                if (yPosition > -this.lineHeight * 2 && yPosition < this.height + this.lineHeight * 2) {
                    // Black outline - thinner
                    this.ctx.strokeStyle = '#000000';
                    this.ctx.lineWidth = 6;
                    this.ctx.lineJoin = 'round';
                    this.ctx.strokeText(line, this.padding, yPosition);
                    
                    // Subtle shadow for depth
                    this.ctx.shadowBlur = 8;
                    this.ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
                    this.ctx.shadowOffsetX = 2;
                    this.ctx.shadowOffsetY = 2;
                    
                    // Main text - Pure white
                    this.ctx.fillStyle = '#FFFFFF';
                    this.ctx.fillText(line, this.padding, yPosition);
                    
                    // Reset shadow
                    this.ctx.shadowBlur = 0;
                    this.ctx.shadowOffsetX = 0;
                    this.ctx.shadowOffsetY = 0;
                }
                
                yPosition += this.lineHeight;
            });
            
            // Add spacing between quotes
            yPosition += this.lineHeight * 0.6;
        });
        
        this.ctx.restore();
    }
    
    getFontFamily() {
        const fontStyle = this.fontStyleSelect ? this.fontStyleSelect.value : 'montserrat';
        const fonts = {
            'montserrat': 'Montserrat',
            'oswald': 'Oswald',
            'anton': 'Anton',
            'poppins': 'Poppins'
        };
        return fonts[fontStyle] || 'Montserrat';
    }
    
    startRecording() {
        this.recordedChunks = [];
        
        const stream = this.canvas.captureStream(30); // 30 FPS
        this.mediaRecorder = new MediaRecorder(stream, {
            mimeType: 'video/webm;codecs=vp9',
            videoBitsPerSecond: 5000000 // 5 Mbps
        });
        
        this.mediaRecorder.ondataavailable = (event) => {
            if (event.data.size > 0) {
                this.recordedChunks.push(event.data);
            }
        };
        
        this.mediaRecorder.onstop = () => {
            this.statusSpan.textContent = 'Recording saved! Click download.';
        };
        
        this.mediaRecorder.start(100); // Collect data every 100ms
    }
    
    downloadVideo() {
        if (this.recordedChunks.length === 0) {
            alert('Pehle video play karo aur recording complete hone do!');
            return;
        }
        
        const blob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `shorts-video-${Date.now()}.webm`;
        a.click();
        
        URL.revokeObjectURL(url);
        this.statusSpan.textContent = 'Video downloaded!';
    }
}

// Initialize the generator
const generator = new ShortsVideoGenerator();
