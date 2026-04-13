import * as THREE from 'three';

// Función que crea textura de las partículas de fuego
function createFireTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64; canvas.height = 64;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.2, 'rgba(255,255,255,0.8)');
    gradient.addColorStop(0.5, 'rgba(255,100,0,0.5)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(canvas);
}

// Vectores globales para evitar instanciación dinámica (evitar garbage collection para rednimiento)
const _shipTempVec = new THREE.Vector3();
const _particleDir = new THREE.Vector3();

export class Ship {
    constructor(model, scene, debugging = false) {
        this.mesh = model;
        this.scene = scene;
        this.debugging = debugging;
        this.scene.add(this.mesh);

        //   Material de la nave
        this.mesh.traverse((child) => {
            if (child.isMesh) {
                const m = child.material;
                m.metalness = 0.95; 
                m.roughness = 0.4; 
            }
        });

        // Parámetros de movimiento
        this.settings = {
            // Velocidades
            baseSpeedZ: -50.0, // Velocidad constante de avance (negativa en Z)
            maxSideSpeed: 6.0, // Velocidad máxima en X e Y
            velLerp: 0.02, // Inercia del movimiento
            
            // Rotación
            inputLerp: 0.03, // Lerp de rotación por input del jugador        
            returnLerp: 0.01, // Lerp de vuelta a posición normal si no hay input
            meshLerp: 0.05,         
            maxPitch: 0.3, // Cabeceo máximo (Rotación en X)
            maxYaw: 0.2, // Giro máximo (Rotación en Y)
            maxRoll: 0.6 // Inclinación lateral máxima (Rotación en Z)
        };

        // Estado
        this.velocity = new THREE.Vector3(0, 0, this.settings.baseSpeedZ);
        this.currentRotation = new THREE.Euler(0, 0, 0);
        this.engineActive = false;
        this.internalTime = 0; 

        // Crear componentes
        this.createExhaust();
        this.createCannons();
        this.createHeadlights();
        this.setupParticles();
        this.setupPhysicsData();

        // Crear malla de colisión visual en debug
        if(this.debugging){
            this._createDebugHelpers();
        }
    }

    // Inicializar partículas
    setupParticles() {
        this.particlePoolSize = 50; 
        this.particlePool = [];
        this.fireTexture = createFireTexture();
        this.particleTimer = 0;

        const fireParticleMaterial = new THREE.SpriteMaterial({
            map: this.fireTexture,
            blending: THREE.AdditiveBlending,
            transparent: true,
            depthWrite: false,
            opacity: 0.6
        });
        
        for (let i = 0; i < this.particlePoolSize; i++) {
            const p = new THREE.Sprite(fireParticleMaterial);
            p.visible = false; 
            p.userData = { active: false, life: 0, velocity: new THREE.Vector3() };
            this.scene.add(p);
            this.particlePool.push(p);
        }
    }

    // Inicializar cajas de colisión (ficticias, no hay colisiones reales, son cálculos matemáticos simples)
    setupPhysicsData() {
        this.bodyHitbox = {
            center: new THREE.Vector3(0, 0, 0),
            nose: new THREE.Vector3(0, 0, -0.02),
            tail: new THREE.Vector3(0, 0, 0.02),
            radius: 0.008
        };
        this.wingHitbox = {
            halfWidth: 0.035,
            halfHeight: 0.002,
            halfLength: 0.005,
            offsetZ: 0.015
        };

        this._vAB = new THREE.Vector3();
        this._vAP = new THREE.Vector3();
        this._vClosest = new THREE.Vector3();
        this._tempV1 = new THREE.Vector3();
        this._tempAsteroidLocal = new THREE.Vector3();
    }

    createHeadlights() {
        this.headlight = new THREE.SpotLight(0xffffff, 150, 100, Math.PI / 4, 0.4, 2);
        this.headlight.position.set(0, 0, -0.05); 
        this.mesh.add(this.headlight);
        this.lightTarget = new THREE.Object3D();
        this.lightTarget.position.set(0, 0, -20); 
        this.mesh.add(this.lightTarget);
        this.headlight.target = this.lightTarget;
    }

    createExhaust(){
        this.exhaustPoint = new THREE.Object3D();
        this.exhaustPoint.position.set(0, 0, 0.034); 
        this.mesh.add(this.exhaustPoint);
        this.engineLight = new THREE.PointLight(0xff4400, 0, 7, 1);
        this.exhaustPoint.add(this.engineLight);
    }

    createCannons(){
        this.cannonL = new THREE.Object3D();
        this.cannonR = new THREE.Object3D();
        this.cannonL.position.set(-0.033, 0, -0.03); 
        this.cannonR.position.set(0.033, 0, -0.03);
        this.mesh.add(this.cannonL); 
        this.cannonR.position.set(0.033, 0, -0.03);
        this.mesh.add(this.cannonR);
    }

    update(input, delta) {
        if (this.engineActive) {
            // Cálculo de velocidad segñun input
            const targetVelX = input.x * this.settings.maxSideSpeed;
            const targetVelY = input.y * this.settings.maxSideSpeed;

            // Aplicar lerp para simular inercia
            this.velocity.x = THREE.MathUtils.lerp(this.velocity.x, targetVelX, this.settings.velLerp);
            this.velocity.y = THREE.MathUtils.lerp(this.velocity.y, targetVelY, this.settings.velLerp);
            
            // Velocidad de avanze constante
            this.velocity.z = this.settings.baseSpeedZ;

            // Calcular rotación suavizada
            const targetPitch = input.y * this.settings.maxPitch;
            const targetYaw = -input.x * this.settings.maxYaw;
            const targetRoll = -input.x * this.settings.maxRoll;

            const pitchLerp = (input.y !== 0) ? this.settings.inputLerp : this.settings.returnLerp;
            const yawLerp = (input.x !== 0) ? this.settings.inputLerp : this.settings.returnLerp;

            this.currentRotation.x = THREE.MathUtils.lerp(this.currentRotation.x, targetPitch, pitchLerp);
            this.currentRotation.y = THREE.MathUtils.lerp(this.currentRotation.y, targetYaw, yawLerp);
            this.currentRotation.z = THREE.MathUtils.lerp(this.currentRotation.z, targetRoll, this.settings.inputLerp);

            // Efectos visuales del motor
            this.internalTime += delta * 15;
            this.engineLight.intensity = 6 + Math.sin(this.internalTime) * 2;
            this.particleTimer += delta;
            if (this.particleTimer > 0.01) {
                this.spawnParticle();
                this.particleTimer = 0;
            }
        } else {
            this.engineLight.intensity = 0;
        }

        // Aplicar rotación
        this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, this.currentRotation.x, this.settings.meshLerp);
        this.mesh.rotation.y = THREE.MathUtils.lerp(this.mesh.rotation.y, this.currentRotation.y, this.settings.meshLerp);
        this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, this.currentRotation.z, this.settings.meshLerp);

        this.updateParticles(delta);
    }

    spawnParticle() {
        const particle = this.particlePool.find(p => !p.userData.active);
        if (particle) {
            particle.userData.active = true;
            particle.userData.life = 1 + Math.random() * 2;
            particle.visible = true;

            this.exhaustPoint.getWorldPosition(_shipTempVec);
            particle.position.copy(_shipTempVec);

            // Dirección de salida
            _particleDir.set(
                (Math.random() - 0.5) * 0.01, 
                (Math.random() - 0.5) * 0.01, 
                0.03 + Math.random() * 0.05   
            );

            // Orientamos el vector según el quaternion actual de la malla (para respetar rotación de la nave)
            _particleDir.applyQuaternion(this.mesh.quaternion);

            particle.userData.velocity.copy(_particleDir);
        }
    }

    updateParticles(delta) {
        for (let i = 0; i < this.particlePoolSize; i++) {
            const p = this.particlePool[i];
            if (!p.userData.active) continue;

            p.userData.life -= delta * 2.5;
            
            // Movimiento relativo al mundo (usando la velocidad que devolvemos al Game)
            p.position.x += p.userData.velocity.x - (this.velocity.x * delta);
            p.position.y += p.userData.velocity.y - (this.velocity.y * delta);
            p.position.z += p.userData.velocity.z;

            const s = Math.max(0, p.userData.life * 0.4);
            p.scale.set(s, s, s);

            if (p.userData.life <= 0) {
                p.userData.active = false;
                p.visible = false;
            }
        }
    }

    getSpeed() { return this.velocity; }

    checkCollision(asteroid) {
        if (!asteroid.active) return false;

        const astPos = asteroid.mesh.position;
        const astRadius = asteroid.mesh.scale.x * 0.95;
        const shipScale = this.mesh.scale.x;

        // --- Colision con el cuerpo (3 esferas) ---
        // Iterar por las 3 esferas
        const bodyParts = ['nose', 'center', 'tail'];
        for (let part of bodyParts) {
            // Convertir la posición local de la esfera a posición de mundo
            this.mesh.localToWorld(this._tempV1.copy(this.bodyHitbox[part]));
            
            const dist = astPos.distanceTo(this._tempV1);
            const combinedRadius = (this.bodyHitbox.radius * shipScale) + astRadius;

            if (dist < combinedRadius) return true; // Colisión detectada en una de las esferas
        }

        // --- Colision con las alas ---
        // Pasar el asteroide al espacio local de la nave
        this.mesh.worldToLocal(this._tempAsteroidLocal.copy(astPos));
        
        // Ajustar por el offset de las alas en Z
        this._tempAsteroidLocal.z -= this.wingHitbox.offsetZ;

        // Punto más cercano dentro de la caja de las alas al centro del asteroide
        const closestX = THREE.MathUtils.clamp(this._tempAsteroidLocal.x, -this.wingHitbox.halfWidth, this.wingHitbox.halfWidth);
        const closestY = THREE.MathUtils.clamp(this._tempAsteroidLocal.y, -this.wingHitbox.halfHeight, this.wingHitbox.halfHeight);
        const closestZ = THREE.MathUtils.clamp(this._tempAsteroidLocal.z, -this.wingHitbox.halfLength, this.wingHitbox.halfLength);

        this._tempV1.set(closestX, closestY, closestZ);
        
        // La distancia desde el punto más cercano de la caja al centro del asteroide
        const distToWings = this._tempV1.distanceTo(this._tempAsteroidLocal);

        // Si la distancia es menor que el radio del asteroide (escalado localmente) han chocado
        const localAstRadius = astRadius / shipScale;
        if (distToWings < localAstRadius) return true;

        return false;
    }

    _createDebugHelpers() {
        // Material semitransparente para ver a través de la nave
        const debugMat = new THREE.MeshBasicMaterial({ 
            color: 0x1111ff, 
            wireframe: true,
            transparent: true,
            opacity: 0.5,
            depthTest: false
        });

        const sphereGeo = new THREE.SphereGeometry(this.bodyHitbox.radius, 8, 8);

        // 1. Esferas del Cuerpo (Hijas directas de la malla)
        this.bodyHelpers = {};
        ['nose', 'center', 'tail'].forEach(part => {
            const h = new THREE.Mesh(sphereGeo, debugMat);
            // Posicionamos en el espacio LOCAL de la nave
            h.position.copy(this.bodyHitbox[part]);
            this.mesh.add(h);
            this.bodyHelpers[part] = h;
        });

        // 2. Caja de las Alas
        const wingGeo = new THREE.BoxGeometry(
            this.wingHitbox.halfWidth * 2, 
            this.wingHitbox.halfHeight * 2, 
            this.wingHitbox.halfLength * 2
        );
        this.wingHelper = new THREE.Mesh(wingGeo, debugMat);
        
        // Posición local de las alas
        this.wingHelper.position.set(0, 0, this.wingHitbox.offsetZ);
        this.mesh.add(this.wingHelper); // <--- También hijo de la nave
    }
}