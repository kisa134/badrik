/**
 * Solana Mining Game - Main Logic
 *
 * Система майнинга с хэшированием, энергией и бустами
 */

class SolanaMiningGame {
    constructor() {
        // ==================== STATE ====================
        this.wallet = null;
        this.walletAddress = null;

        // Energy System
        this.maxEnergy = 1000;
        this.currentEnergy = 1000;
        this.energyRegenRate = 10; // per minute
        this.energyCostPerMine = 10;

        // Mining State
        this.isMining = false;
        this.totalMined = 0;
        this.blocksFound = 0;
        this.tokenBalance = 0;
        this.hashrate = 0;

        // Mining Difficulty
        this.difficulty = 4; // Number of leading zeros required
        this.blockReward = 0.1; // MINE tokens per block

        // Boost System
        this.activeBoosts = [];
        this.currentMiningMode = {
            name: 'Обычный',
            multiplier: 1,
            icon: '⛏️'
        };

        // Pool Stats (mock data - would come from backend)
        this.poolStats = {
            activeMiners: 0,
            totalHashrate: 0,
            myShare: 0,
            poolRewards: 0
        };

        // Canvas for visualization
        this.canvas = null;
        this.ctx = null;
        this.particles = [];

        // Intervals
        this.miningInterval = null;
        this.energyRegenInterval = null;
        this.updateInterval = null;

        this.init();
    }

    // ==================== INITIALIZATION ====================
    init() {
        console.log('🚀 Solana Mining Game initialized');

        this.setupCanvas();
        this.setupEventListeners();
        this.startEnergyRegen();
        this.startUIUpdates();
        this.loadFromLocalStorage();
        this.updateUI();
    }

    setupCanvas() {
        this.canvas = document.getElementById('miningCanvas');
        this.ctx = this.canvas.getContext('2d');
        this.animateCanvas();
    }

    setupEventListeners() {
        // Wallet
        document.getElementById('connectWallet').addEventListener('click', () => this.connectWallet());

        // Mining controls
        document.getElementById('startMining').addEventListener('click', () => this.startMining());
        document.getElementById('stopMining').addEventListener('click', () => this.stopMining());

        // Boost shop
        document.querySelectorAll('.btn-buy').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const boostType = e.target.dataset.boost;
                this.buyBoost(boostType);
            });
        });
    }

    // ==================== WALLET ====================
    async connectWallet() {
        try {
            // Check if Phantom is installed
            const isPhantomInstalled = window.solana && window.solana.isPhantom;

            if (!isPhantomInstalled) {
                this.showNotification(
                    '⚠️ Phantom Wallet не установлен! Установите его с phantom.app',
                    'warning'
                );
                window.open('https://phantom.app/', '_blank');
                return;
            }

            // Connect
            const resp = await window.solana.connect();
            this.wallet = window.solana;
            this.walletAddress = resp.publicKey.toString();

            // Update UI
            document.getElementById('connectWallet').style.display = 'none';
            document.getElementById('walletInfo').style.display = 'flex';
            document.getElementById('walletAddress').textContent =
                this.walletAddress.slice(0, 4) + '...' + this.walletAddress.slice(-4);

            // Get balance (mock - would need real Solana integration)
            this.updateWalletBalance();

            this.showNotification('✅ Кошелёк подключен успешно!', 'success');

        } catch (error) {
            console.error('Wallet connection error:', error);
            this.showNotification('❌ Ошибка подключения кошелька', 'error');
        }
    }

    async updateWalletBalance() {
        // Mock balance - in real app would query Solana blockchain
        document.getElementById('walletBalance').textContent = '1.234 SOL';
    }

    // ==================== MINING ====================
    startMining() {
        if (this.isMining) return;

        if (this.currentEnergy < this.energyCostPerMine) {
            this.showNotification('⚠️ Недостаточно энергии! Купите буст или подождите восстановления.', 'warning');
            return;
        }

        this.isMining = true;

        // Update UI
        document.getElementById('startMining').style.display = 'none';
        document.getElementById('stopMining').style.display = 'block';
        document.querySelector('.mining-visual').classList.add('mining-active');

        this.showNotification('⛏️ Майнинг начат!', 'info');

        // Start mining loop
        this.mine();
        this.miningInterval = setInterval(() => this.mine(), 1000 / this.currentMiningMode.multiplier);

        // Update pool stats
        this.poolStats.activeMiners++;
    }

    stopMining() {
        if (!this.isMining) return;

        this.isMining = false;
        clearInterval(this.miningInterval);

        // Update UI
        document.getElementById('startMining').style.display = 'block';
        document.getElementById('stopMining').style.display = 'none';
        document.querySelector('.mining-visual').classList.remove('mining-active');

        this.showNotification('⏸️ Майнинг остановлен', 'info');

        // Update pool stats
        this.poolStats.activeMiners = Math.max(0, this.poolStats.activeMiners - 1);
    }

    async mine() {
        if (!this.isMining) return;

        // Check energy
        if (this.currentEnergy < this.energyCostPerMine) {
            this.stopMining();
            this.showNotification('⚡ Энергия закончилась!', 'warning');
            return;
        }

        // Consume energy
        this.currentEnergy -= this.energyCostPerMine;

        // Generate random nonce
        const nonce = Math.floor(Math.random() * 1000000);
        const timestamp = Date.now();
        const data = `${this.walletAddress || 'anonymous'}_${timestamp}_${nonce}`;

        // Hash the data
        const hash = await this.sha256(data);

        // Display hash
        this.displayHash(hash);

        // Check if valid (starts with difficulty zeros)
        const target = '0'.repeat(this.difficulty);
        if (hash.startsWith(target)) {
            this.onBlockFound(hash);
        }

        // Update hashrate
        this.hashrate = Math.floor(Math.random() * 50 + 50) * this.currentMiningMode.multiplier;
        this.poolStats.totalHashrate = this.hashrate + Math.floor(Math.random() * 500);

        this.updateUI();
    }

    async sha256(message) {
        // Use Web Crypto API for real SHA-256 hashing
        const msgBuffer = new TextEncoder().encode(message);
        const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        return hashHex;
    }

    onBlockFound(hash) {
        this.blocksFound++;

        // Calculate reward with boost multiplier
        const reward = this.blockReward * this.currentMiningMode.multiplier;
        this.tokenBalance += reward;
        this.totalMined += reward;

        // Pool rewards (10% of block reward shared)
        this.poolStats.poolRewards += reward * 0.1;

        this.showNotification(
            `🎉 Блок найден! Награда: ${reward.toFixed(3)} MINE\nHash: ${hash.slice(0, 16)}...`,
            'success'
        );

        // Create particle explosion
        this.createParticleExplosion();

        this.saveToLocalStorage();
    }

    displayHash(hash) {
        const hashDisplay = document.getElementById('hashDisplay');
        hashDisplay.textContent = `Current Hash: ${hash}`;

        // Highlight if valid
        const target = '0'.repeat(this.difficulty);
        if (hash.startsWith(target)) {
            hashDisplay.style.color = '#38ef7d';
            hashDisplay.style.fontWeight = 'bold';
        } else {
            hashDisplay.style.color = '#fff';
            hashDisplay.style.fontWeight = 'normal';
        }
    }

    // ==================== ENERGY SYSTEM ====================
    startEnergyRegen() {
        // Regenerate energy every minute
        this.energyRegenInterval = setInterval(() => {
            if (this.currentEnergy < this.maxEnergy) {
                this.currentEnergy = Math.min(
                    this.maxEnergy,
                    this.currentEnergy + this.energyRegenRate
                );
                this.updateUI();
            }
        }, 60000 / 60); // Update every second for smooth animation
    }

    // ==================== BOOST SYSTEM ====================
    buyBoost(boostType) {
        if (!this.wallet) {
            this.showNotification('⚠️ Сначала подключите кошелёк!', 'warning');
            return;
        }

        const boosts = {
            'energy-100': {
                name: 'Energy +100',
                price: 0.01,
                effect: () => {
                    this.currentEnergy = Math.min(this.maxEnergy, this.currentEnergy + 100);
                    this.showNotification('⚡ +100 энергии!', 'success');
                }
            },
            'energy-max': {
                name: 'Energy Max',
                price: 0.05,
                effect: () => {
                    this.currentEnergy = this.maxEnergy;
                    this.showNotification('⚡⚡ Энергия полностью восстановлена!', 'success');
                }
            },
            'turbo': {
                name: 'Turbo Mode',
                price: 0.1,
                duration: 3600, // 1 hour in seconds
                multiplier: 5,
                icon: '🔥',
                effect: () => {
                    this.activateBoost('turbo', 'Turbo Mode (5×)', 5, 3600, '🔥');
                }
            },
            'super': {
                name: 'Super Mode',
                price: 0.2,
                duration: 3600,
                multiplier: 10,
                icon: '💨',
                effect: () => {
                    this.activateBoost('super', 'Super Mode (10×)', 10, 3600, '💨');
                }
            },
            'nitro': {
                name: 'Nitro Mode',
                price: 0.5,
                duration: 3600,
                multiplier: 20,
                icon: '⚡🔥',
                effect: () => {
                    this.activateBoost('nitro', 'Nitro Mode (20×)', 20, 3600, '⚡🔥');
                }
            },
            'offline': {
                name: 'Offline Mining',
                price: 1.0,
                effect: () => {
                    this.showNotification(
                        '🌙 Offline Mining активирован на 24 часа! Сервер майнит за вас.',
                        'success'
                    );
                    // In real app, would activate server-side mining
                }
            },
            'energy-cap': {
                name: 'Energy Cap +500',
                price: 0.15,
                effect: () => {
                    this.maxEnergy += 500;
                    this.currentEnergy += 500;
                    this.showNotification('📈 Максимум энергии увеличен на 500!', 'success');
                    this.saveToLocalStorage();
                }
            },
            'regen': {
                name: 'Regen +5/min',
                price: 0.2,
                effect: () => {
                    this.energyRegenRate += 5;
                    this.showNotification('♻️ Регенерация увеличена на +5/мин!', 'success');
                    this.saveToLocalStorage();
                }
            }
        };

        const boost = boosts[boostType];
        if (!boost) return;

        // Mock payment confirmation
        const confirmed = confirm(
            `Купить ${boost.name} за ${boost.price} SOL?`
        );

        if (confirmed) {
            // In real app, would process Solana transaction here
            boost.effect();
            this.updateUI();
        }
    }

    activateBoost(id, name, multiplier, duration, icon) {
        // Check if boost already active
        const existing = this.activeBoosts.find(b => b.id === id);
        if (existing) {
            // Extend duration
            existing.endTime += duration * 1000;
            this.showNotification(`⏱️ ${name} продлён!`, 'success');
        } else {
            // Add new boost
            const boost = {
                id,
                name,
                multiplier,
                icon,
                endTime: Date.now() + duration * 1000
            };
            this.activeBoosts.push(boost);
            this.updateMiningMode();
            this.showNotification(`🚀 ${name} активирован!`, 'success');
        }

        this.updateActiveBoostsUI();
    }

    updateMiningMode() {
        // Get highest multiplier from active boosts
        let bestBoost = null;

        for (const boost of this.activeBoosts) {
            if (!bestBoost || boost.multiplier > bestBoost.multiplier) {
                bestBoost = boost;
            }
        }

        if (bestBoost) {
            this.currentMiningMode = {
                name: bestBoost.name,
                multiplier: bestBoost.multiplier,
                icon: bestBoost.icon
            };
        } else {
            this.currentMiningMode = {
                name: 'Обычный',
                multiplier: 1,
                icon: '⛏️'
            };
        }

        // Restart mining if active
        if (this.isMining) {
            clearInterval(this.miningInterval);
            this.miningInterval = setInterval(() => this.mine(), 1000 / this.currentMiningMode.multiplier);
        }
    }

    updateActiveBoostsUI() {
        const container = document.getElementById('activeBoostsList');

        if (this.activeBoosts.length === 0) {
            container.innerHTML = '<p class="no-boosts">Нет активных бустов</p>';
            return;
        }

        container.innerHTML = '';

        this.activeBoosts.forEach(boost => {
            const timeLeft = Math.max(0, boost.endTime - Date.now());
            const minutes = Math.floor(timeLeft / 60000);
            const seconds = Math.floor((timeLeft % 60000) / 1000);

            const boostEl = document.createElement('div');
            boostEl.className = 'boost-item';
            boostEl.innerHTML = `
                <div class="boost-item-icon">${boost.icon}</div>
                <div class="boost-item-info">
                    <div class="boost-item-name">${boost.name}</div>
                    <div class="boost-item-timer">${minutes}:${seconds.toString().padStart(2, '0')}</div>
                </div>
            `;
            container.appendChild(boostEl);
        });
    }

    checkExpiredBoosts() {
        const now = Date.now();
        const expired = this.activeBoosts.filter(b => b.endTime <= now);

        expired.forEach(boost => {
            this.showNotification(`⏱️ ${boost.name} истёк`, 'info');
        });

        this.activeBoosts = this.activeBoosts.filter(b => b.endTime > now);

        if (expired.length > 0) {
            this.updateMiningMode();
            this.updateActiveBoostsUI();
        }
    }

    // ==================== CANVAS ANIMATION ====================
    animateCanvas() {
        if (!this.ctx) return;

        const width = this.canvas.width;
        const height = this.canvas.height;

        // Clear canvas
        this.ctx.fillStyle = 'rgba(0, 0, 0, 0.1)';
        this.ctx.fillRect(0, 0, width, height);

        // Draw grid
        this.ctx.strokeStyle = 'rgba(102, 126, 234, 0.2)';
        this.ctx.lineWidth = 1;

        for (let x = 0; x < width; x += 50) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, height);
            this.ctx.stroke();
        }

        for (let y = 0; y < height; y += 50) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(width, y);
            this.ctx.stroke();
        }

        // Draw particles
        this.particles.forEach((p, i) => {
            p.x += p.vx;
            p.y += p.vy;
            p.life -= 0.01;

            if (p.life <= 0) {
                this.particles.splice(i, 1);
                return;
            }

            this.ctx.fillStyle = `rgba(${p.r}, ${p.g}, ${p.b}, ${p.life})`;
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            this.ctx.fill();
        });

        // If mining, add random particles
        if (this.isMining && Math.random() < 0.3) {
            this.particles.push({
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 2,
                vy: (Math.random() - 0.5) * 2,
                size: Math.random() * 3 + 1,
                r: 56,
                g: 239,
                b: 125,
                life: 1
            });
        }

        requestAnimationFrame(() => this.animateCanvas());
    }

    createParticleExplosion() {
        const width = this.canvas.width;
        const height = this.canvas.height;
        const centerX = width / 2;
        const centerY = height / 2;

        for (let i = 0; i < 50; i++) {
            const angle = (Math.PI * 2 * i) / 50;
            const speed = Math.random() * 5 + 2;

            this.particles.push({
                x: centerX,
                y: centerY,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                size: Math.random() * 4 + 2,
                r: 255,
                g: 215,
                b: 0,
                life: 1
            });
        }
    }

    // ==================== UI UPDATES ====================
    startUIUpdates() {
        this.updateInterval = setInterval(() => {
            this.updateUI();
            this.checkExpiredBoosts();
            this.updateActiveBoostsUI();
        }, 1000);
    }

    updateUI() {
        // Energy
        const energyPercent = (this.currentEnergy / this.maxEnergy) * 100;
        document.getElementById('energyFill').style.width = `${energyPercent}%`;
        document.getElementById('currentEnergy').textContent = Math.floor(this.currentEnergy);
        document.getElementById('maxEnergy').textContent = this.maxEnergy;
        document.getElementById('energyRegen').textContent = this.energyRegenRate;

        // Balance
        document.getElementById('tokenBalance').textContent = this.tokenBalance.toFixed(3);

        // Stats
        document.getElementById('totalMined').textContent = this.totalMined.toFixed(3);
        document.getElementById('hashrate').textContent = this.hashrate;
        document.getElementById('blocksFound').textContent = this.blocksFound;

        // Mining mode
        document.getElementById('currentMode').textContent =
            `${this.currentMiningMode.name} (${this.currentMiningMode.multiplier}×)`;

        // Pool stats
        document.getElementById('activeMinersPer').textContent = this.poolStats.activeMiners;
        document.getElementById('poolHashrate').textContent = this.poolStats.totalHashrate;

        if (this.poolStats.totalHashrate > 0) {
            this.poolStats.myShare = (this.hashrate / this.poolStats.totalHashrate * 100).toFixed(2);
        }
        document.getElementById('poolShare').textContent = `${this.poolStats.myShare}%`;
        document.getElementById('poolRewards').textContent = this.poolStats.poolRewards.toFixed(3);
    }

    // ==================== NOTIFICATIONS ====================
    showNotification(message, type = 'info') {
        const container = document.getElementById('notifications');

        const notif = document.createElement('div');
        notif.className = `notification ${type}`;
        notif.textContent = message;

        container.appendChild(notif);

        // Auto remove after 5 seconds
        setTimeout(() => {
            notif.style.animation = 'slideIn 0.3s ease reverse';
            setTimeout(() => notif.remove(), 300);
        }, 5000);
    }

    // ==================== PERSISTENCE ====================
    saveToLocalStorage() {
        const data = {
            totalMined: this.totalMined,
            blocksFound: this.blocksFound,
            tokenBalance: this.tokenBalance,
            maxEnergy: this.maxEnergy,
            energyRegenRate: this.energyRegenRate
        };
        localStorage.setItem('solanaMiningGame', JSON.stringify(data));
    }

    loadFromLocalStorage() {
        const saved = localStorage.getItem('solanaMiningGame');
        if (saved) {
            const data = JSON.parse(saved);
            this.totalMined = data.totalMined || 0;
            this.blocksFound = data.blocksFound || 0;
            this.tokenBalance = data.tokenBalance || 0;
            this.maxEnergy = data.maxEnergy || 1000;
            this.energyRegenRate = data.energyRegenRate || 10;
        }
    }
}

// Initialize game when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.game = new SolanaMiningGame();
});
