export class UIManager {
    constructor() {
        this.menu = document.getElementById('ui-menu');
        this.gameOverScreen = document.getElementById('game-over-screen');
        this.hud = document.getElementById('hud');
        this.scoreElement = document.getElementById('score-container');
        this.finalScoreElement = document.getElementById('final-score');
        this.energyBar = document.getElementById('energy-bar');
        this.btnPlay = document.getElementById('btn-play');
    }

    // Ocultar pantalla de inicio
    hideMenu() {
        if (this.menu) {
            this.menu.style.opacity = '0';
            setTimeout(() => { 
                this.menu.style.display = 'none';
                if (this.hud) this.hud.style.display = 'block';
            }, 1000);
        }
    }

    // Mostrar pantalla de game over
    showGameOver(score) {
        if (this.finalScoreElement) {
            this.finalScoreElement.innerText = Math.floor(score).toString();
        }

        if (this.gameOverScreen) {
            this.gameOverScreen.style.display = 'block'; 
        }

        if (this.hud) {
            this.hud.style.display = 'none';
        }
    }

    // Actualizar puntos en HUD
    updateScore(points) {
        if (this.scoreElement) {
            this.scoreElement.innerText = Math.floor(points).toString();
        }
    }

    // Actualizar energía en HUD
    updateEnergy(percent) {
        if (this.energyBar) {
            const p = Math.max(0, Math.min(1, percent)) * 100;
            this.energyBar.style.width = `${p}%`;
            
            // Color rojo si no llega para 1 disparo
            if (p < 33.3) {
                this.energyBar.style.background = '#ff0000';
                this.energyBar.style.boxShadow = '0 0 15px #ff0000';
            } else {
                this.energyBar.style.background = '#00ff00';
                this.energyBar.style.boxShadow = '0 0 10px #00ff00';
            }
        }
    }
}