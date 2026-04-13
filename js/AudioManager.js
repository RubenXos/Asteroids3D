import * as THREE from 'three';
import { GameEvents } from './Events.js';

export class AudioManager {
    constructor(camera, scene) {
        this.camera = camera;
        this.scene = scene;
        this.listener = new THREE.AudioListener();
        this.camera.add(this.listener);
        this.loader = new THREE.AudioLoader();

        // Sonidos base
        this.bgm = new THREE.Audio(this.listener);
        this.laserSound = new THREE.Audio(this.listener);
        this.explosionSound = new THREE.PositionalAudio(this.listener);

        this.loadAssets();
        this._initEventListeners();
    }

    _initEventListeners() {
        // El manager escucha los eventos y reacciona solo
        GameEvents.addEventListener('play_laser', () => this.playLaser());
        
        GameEvents.addEventListener('play_explosion', (event) => {
            this.playExplosion(event.position);
        });
    }

    loadAssets() {
        // Cargar Banda Sonora
        this.loader.load('sounds/space_ost.m4a', (buffer) => {
            this.bgm.setBuffer(buffer);
            this.bgm.setLoop(true);
            this.bgm.setVolume(0.4);
        });

        // Cargar Láser
        this.loader.load('sounds/laserShoot.wav', (buffer) => {
            this.laserSound.setBuffer(buffer);
            this.laserSound.setVolume(0.3);
        });

        // Cargar Explosión (Posicional)
        this.loader.load('sounds/explosion.wav', (buffer) => {
            this.explosionSound.setBuffer(buffer);
            this.explosionSound.setRefDistance(20); // Distancia a la que empieza a bajar el volumen
            this.explosionSound.setVolume(0.4);
        });
    }

    startMusic() {
        if (this.bgm.buffer && !this.bgm.isPlaying) {
            this.bgm.play();
        }
    }

    updateMusicPitch(difficulty) {
        // Aumentar la velocidad de la música según la dificultad
        if (this.bgm.isPlaying) {
            const newPitch = 1.0 + (difficulty * 0.1);
            this.bgm.setPlaybackRate(newPitch);
        }
    }

    playLaser() {
        if (this.laserSound.isPlaying) this.laserSound.stop();
        this.laserSound.play();
    }

    playExplosion(position) {
        // Reutilizar el sonido posicional
        const sound = new THREE.PositionalAudio(this.listener);
        sound.setBuffer(this.explosionSound.buffer);
        sound.setRefDistance(20);
        sound.setVolume(0.6);
        
        // Crear un objeto invisible temporal en la posición de la explosión
        const tempNode = new THREE.Object3D();
        tempNode.position.copy(position);
        this.scene.add(tempNode); // Añadir a la escena
        
        tempNode.add(sound);
        sound.play();

        // Limpieza automática cuando termine el sonido
        sound.onEnded = () => {
            tempNode.remove(sound);
            this.scene.remove(tempNode);
        };
    }
}