import * as THREE from 'three';
import Stats from 'stats';
import { EffectComposer } from 'composer';
import { RenderPass } from 'render-pass';
import { UnrealBloomPass } from 'bloom';
import { OutputPass } from 'output-pass';
import { GLTFLoader } from 'gltf-loader';

import { Background } from './Background.js';
import { Ship } from './Ship.js';
import { AsteroidPull } from './Asteroid.js';
import { LaserPool } from './Laser.js';
import { MyCamera } from './MyCamera.js';
import { UIManager } from './UIManager.js';
import { AudioManager } from "./AudioManager.js";

class Game {
    constructor() {
        // Variable de debug, activar para ver fps y mallas de colisión.
        this.debugging = false;

        // Control de estado del juego
        this.isRunning = true;
        this.isPlaying = false;
        this.isGameOver = false;

        // Crear escena y cámara
        this.scene = new THREE.Scene();
        this.myCamera = new MyCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

        // Cargar la nave lo primero para que se vea lo mas pronto posible
        this._loadShip();

        // Creación de interfaz
        this.ui = new UIManager();

        // Inicialización de menú de inicio
        this.ui.gameOverScreen.style.display = 'none';
        this.ui.menu.style.display = 'flex';
        this.ui.menu.style.opacity = '1';
        this.ui.hud.style.display = 'none';
        this.ui.btnPlay.disabled = true;
        this.ui.btnPlay.innerText = "CARGANDO...";
        
        // Variables de tiempo y limitador de fps (60)
        this.clock = new THREE.Clock();
        this.fpsInterval = 1000 / 60;
        this.then = performance.now();
        this.timeScale = 1.0; // Para congelar el tiempo en game over

        this.takeoffSpeed = 0; // Para escena inicial de encendido de motores

        // Variables de input
        this.input = { x: 0, y: 0 };
        this.keys = {};

        // Variables de juego
        this.gameTime = 0;
        this.points = 0;
        this.maxEnergy = 3.0; // 3 Disparos seguidos máximo (1 disparo gasta 1 unidad)
        this.energy = this.maxEnergy;
        this.energyRegenFactor = 0.25; // Regeneración lenta

        // Eventos de input
        this._onKeyDown = (e) => this.keys[e.code] = true;
        this._onKeyUp = (e) => this.keys[e.code] = false;
        this._onResize = () => {
            this.myCamera.onResize(window.innerWidth, window.innerHeight);
            this.renderer.setSize(window.innerWidth, window.innerHeight);
            this.composer.setSize(window.innerWidth, window.innerHeight);
        };

        this._initLights(); // Inicializar luz ambiente y direccional de la escena
        this._initEvents(); // Inicializar sistema de eventos (se usa para el sonido)

        // Inicialización de sonido
        this.audio = new AudioManager(this.myCamera.threeCamera, this.scene);
        
        // Inicialización de renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.toneMapping = THREE.ReinhardToneMapping;
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        document.body.appendChild(this.renderer.domElement);

        // Efecto de bloom en postprocesado
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.myCamera.threeCamera));
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.2, 0.1, 0.9); // strength, radius, threshold
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(new OutputPass());

        // Crear elementos principales del juego (además de la nave)
        this.asteroidsPull = new AsteroidPull(this.scene, this.debugging);
        this.laserPool = new LaserPool(this.scene);
        this.background = new Background(this.scene, 800);

        // Variables para escena de game over
        this.impactPoint = new THREE.Vector3();
        this.killerAsteroid = null;

        // Contador de fps si debug está activado
        this.stats = new Stats();
        if(this.debugging){
            document.body.appendChild(this.stats.dom);
        }

        // Forzar compilación de materiales y luces antes de empezar
        this.renderer.compile(this.scene, this.myCamera.threeCamera);
        this.composer.render();

        this.update();

        // Activar botón de inicio tras 1 segundo para dar tiempo a inicializar todo (si no no carga la musica si le das muy rápido)
        setTimeout(() => {
            if (this.ui.btnPlay) {
                this.ui.btnPlay.disabled = false;
                this.ui.btnPlay.innerText = "JUGAR";
            }
        }, 1000)
    }

    // Crear luces de la escena
    _initLights() {
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.5));
        const sun = new THREE.DirectionalLight(0xffffff, 0.4);
        sun.position.set(8, 8, -10);
        this.scene.add(sun);

        const sun2 = new THREE.DirectionalLight(0xffffff, 0.1);
        sun2.position.set(-8, -8, 5);
        this.scene.add(sun2);
    }

    // Inicializar eventos de input del usuario
    _initEvents() {
        window.addEventListener('keydown', this._onKeyDown);
        window.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('resize', this._onResize);

        if (this.ui.btnPlay) {
            this.ui.btnPlay.onclick = () => {
                if (this.ui.btnPlay.disabled) return;
                this.startGame();
            }
        }
    }

    // Método de carga y escalado de la nave
    _loadShip() {
        const loader = new GLTFLoader();
        loader.load('models/ship.glb', (gltf) => {
            const model = gltf.scene;
            const box = new THREE.Box3().setFromObject(model);
            const size = new THREE.Vector3();
            box.getSize(size);
            const scaleFactor = 4 / size.x;
            model.scale.set(scaleFactor, scaleFactor, scaleFactor);
            
            this.ship = new Ship(model, this.scene, this.debugging);
            this.ship.mesh.position.set(0, 0, 4);
        });
    }

    // Comenzar partida
    startGame() {
        this.isPlaying = true;
        if (this.ship) this.ship.engineActive = true; // Encendido de motor de la nave
        this.myCamera.applyShake(0.1, 2); // Efecto de vibración de camara
        this.ui.hideMenu(); // Esconder menú inicio
        this.audio.startMusic(); // Iniciar música
    }

    // Método de actualización de bucle del juego
    update() {
        if (!this.isRunning) return; // Cortar el bucle

        requestAnimationFrame(() => this.update()); // Llamada recursiva para siguiente frame
        
        const now = performance.now();
        const elapsed = now - this.then; // Contador para limitar fps

        if (elapsed > this.fpsInterval) {
            this.then = now - (elapsed % this.fpsInterval);
            
            if(this.debugging){ 
                this.stats.begin(); //Contador de fps
            }
            const delta = this.clock.getDelta();
            this.updateInput(); // Obtener input

            const shipSpeed = this.ship ? this.ship.getSpeed() : new THREE.Vector3();
            this.background.update(delta, shipSpeed); // Actualizar estrellas del fondo

            // Actualizar según estado del juego
            if (this.isGameOver) {
                this.gameOverUpdate(delta);
            } else if (this.isPlaying) {
                this.gameplayUpdate(delta, shipSpeed);
            } else {
                this.menuUpdate();
            }

            this.composer.render(); // Renderizar frame

            if(this.debugging){ 
                this.stats.end(); //Contador de fps
            }
        }
    }

    // Movimiento suave arriba y abajo de la nave en pantalla de inicio
    menuUpdate(){ 
        if (this.ship) {
            this.ship.mesh.position.y = Math.sin(Date.now() * 0.002) * 0.5;
            this.myCamera.threeCamera.lookAt(0, 0, -20);
        }
    }

    // Update durante partida
    gameplayUpdate(delta, shipSpeed) {
        if (!this.ship) return;

        // Sumar tiempo y puntos
        this.gameTime += delta;
        this.points += delta * 5; 

        this.audio.updateMusicPitch(this.getDifficulty()); // Acelerar musica progresivamente
        this.energy = Math.min(this.maxEnergy, this.energy + delta * this.energyRegenFactor); // Actualizar energía
        
        // Actualizar UI
        this.ui.updateEnergy(this.energy / this.maxEnergy);
        this.ui.updateScore(this.points);

        // Efecto inicial de encendido del motor
        if (this.ship.mesh.position.z > 0.01) {
            let targetSpeed = Math.min(this.ship.mesh.position.z * 3, 2);
            this.takeoffSpeed = THREE.MathUtils.lerp(this.takeoffSpeed, targetSpeed, 0.8);
            this.ship.mesh.position.z -= this.takeoffSpeed * delta;
        } else {
            this.ship.mesh.position.z = 0;
        }

        this.ship.update(this.input, delta); // Actualizar nave
        this.asteroidsPull.updateActiveAsteroids(this.getDifficulty(), delta, shipSpeed); // Actualizar asteroides
        this.laserPool.update(delta, 10); // Actualizar laseres
        
        if (this.shootRequested) { // Disparar si se ha pulsado espacio
            if (this.energy >= 1.0) {
                this.laserPool.fire(this.ship.cannonL, this.ship.cannonR, this.ship.mesh.rotation, this.gameTime);
                this.energy -= 1.0;
                this.audio.playLaser(); 
            }
            this.shootRequested = false;
        }
        // Comprobar colisiones
        this.asteroidsPull.checkLaserCollisions(this.laserPool); 
        this.checkForShipCollision(); 
        // Actualizar camara
        this.myCamera.update(shipSpeed, delta); 
    }

    // Rotación de cámara en torno a la escena de colisión
    gameOverUpdate(delta) {
        this.timeScale = THREE.MathUtils.lerp(this.timeScale, 0, 0.05);
        this.ship.mesh.position.copy(this.frozenShipPos);
        if (this.killerAsteroid) this.killerAsteroid.mesh.position.copy(this.frozenAsteroidPos);

        this.asteroidsPull.updateActiveAsteroids(0, delta * this.timeScale, {x:0, y:0});
        this.myCamera.updateOrbit(this.impactPoint, delta);
    }

    // Actualizar estado de las teclas
    updateInput() {
        if (this.isPlaying) {
            this.input.x = (this.keys['ArrowLeft'] || this.keys['KeyA']) ? -1 : (this.keys['ArrowRight'] || this.keys['KeyD']) ? 1 : 0;
            this.input.y = (this.keys['ArrowUp'] || this.keys['KeyW']) ? 1 : (this.keys['ArrowDown'] || this.keys['KeyS']) ? -1 : 0;

            if (this.keys['Space'] === true) {
                this.shootRequested = true;
                this.keys['Space'] = 'processed';
            }
        } else if (this.isGameOver && this.keys["KeyR"]) {
            // Reinicio de partida
            if (window.initNewGame) window.initNewGame();
        }
    }

    // Comprobar choques de la nave con asteroides
    checkForShipCollision() {
        for (let asteroid of this.asteroidsPull.pool) {
            if (asteroid.active && this.ship.checkCollision(asteroid)) {
                this.triggerGameOver(asteroid);
                break;
            }
        }
    }

    // Lanzar game over
    triggerGameOver(asteroid) {
        if (this.isGameOver) return; 
        this.isGameOver = true;
        this.isPlaying = false;
        this.timeScale = 1.0;
        this.frozenShipPos = this.ship.mesh.position.clone();
        this.frozenAsteroidPos = asteroid.mesh.position.clone();
        const dir = new THREE.Vector3().subVectors(this.frozenAsteroidPos, this.frozenShipPos).normalize();
        const dist = 2.5; // Distancia entre la nave y el centro de la explosión al chocar con un asteroide
        this.impactPoint.copy(this.frozenShipPos).addScaledVector(dir, dist);
        this.killerAsteroid = asteroid;
        this.ui.showGameOver(this.points); 
        this.myCamera.initOrbit(this.impactPoint);
        this.audio.playExplosion(this.impactPoint); 
        this.audio.bgm.setVolume(0.1); 
        this.asteroidsPull.explode(this.impactPoint, 200); 
    }

    getDifficulty() {
        return this.gameTime / 60;
    }

    // Método de limpieza de memoria entre partidas
    destroy() {
        this.isRunning = false; // Detener bucle
        
        // Eliminar eventos
        window.removeEventListener('keydown', this._onKeyDown);
        window.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('resize', this._onResize);

        // Detener sonidos
        if (this.audio && this.audio.bgm) {
            this.audio.bgm.stop();
        }

        // Limpiar recursos de GPU (VRAM)
        this.scene.traverse((object) => {
            if (object.isMesh) {
                object.geometry.dispose();
                if (Array.isArray(object.material)) {
                    object.material.forEach(m => this.disposeMaterial(m));
                } else {
                    this.disposeMaterial(object.material);
                }
            }
        });

        // Limpiar Renderer y DOM
        if (this.renderer) {
            this.renderer.dispose();
            if (this.renderer.domElement && this.renderer.domElement.parentNode) {
                this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
            }
        }
        
        if (this.stats && this.stats.dom.parentNode) {
            this.stats.dom.parentNode.removeChild(this.stats.dom);
        }
    }

    disposeMaterial(mat) {
        mat.dispose();
        // Eliminar texturas si existen
        for (const key of Object.keys(mat)) {
            if (mat[key] && mat[key].isTexture) {
                mat[key].dispose();
            }
        }
    }
}

export { Game };