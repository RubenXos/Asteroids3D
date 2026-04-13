import * as THREE from 'three';
import { GameEvents } from './Events.js';

// Función de ruido para la forma del asteroide
function noise(x, y, z) {
    return (Math.sin(x * 2.1) * Math.cos(y * 2.1) * Math.sin(z * 2.1) + 
            Math.sin(x * 4.3) * Math.cos(y * 4.3) * Math.sin(z * 4.3)) * 0.5;
}

// Función que crea una textura de ruido en escala de grises
function createNoiseTexture(size = 512) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(size, size);

    for (let i = 0; i < imgData.data.length; i += 4) {
        // Escala de grises
        const v = 50 + Math.random() * 200;  
        imgData.data[i] = v; 
        imgData.data[i + 1] = v; 
        imgData.data[i + 2] = v;
        imgData.data[i + 3] = 255; 
    }
    ctx.putImageData(imgData, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    // Escala de la textura grande
    texture.repeat.set(0.1, 0.1); 
    
    return texture;
}

export class AsteroidPull {
    constructor(scene, debugging = false) {
        this.scene = scene;
        this.debugging = debugging;
        this.pool = [];
        this.poolSize = 600; // Pool muy grande
        this.numVariants = 20; // Número de variantes de geometría y texturas (todos son clones de estos 20)

        // Parámetros de spawn
        this.baseSpawnPerSecond = 2; // 2 asteroides por segundo de base
        this.spawnPerSecondDifficultyIncrease = 4; // + 4 asteroides/s cada minuto (gradual)
        this.spawnTimer = 0;
        this.spawnZ = -250; // Distancia de spawn
        this.killZ = 60; // Distancia de reciclaje 
        this.spawnRange = 140; // Rango lateral de spawn (en X e Y)
        this.fadeInDist = 100; // Distancia de fundido de tamaño al aparecer

        // Parámetros de tamaño
        this.bigAsteroidBaseSize = 6;
        this.smallAsteroidBaseSize = 2;
        this.sizeVariation = 0.8; // Máximo un 80% más grande que el tamaño base

        // Parámetros de movimiento
        this.baseSpeed = 25; // Velocidad base en Z
        this.driftFactor = 15; // Velocidad lateral máxima (aleatoria)
        this.difficultySpeedIncrease = 25; // Aumento de velocidad base en Z cada minuto (gradual)

        // Inicializar pools
        this.initAsteroidPull();
        this.initParticlePool();

        this.tempColor = new THREE.Color(); // Para variación de color de partículas
    }

    initAsteroidPull(){
        // Crear textura compartida
        const globalNoiseTexture = createNoiseTexture();  
        // Crear el material compartido
        const asteroidMaterial = new THREE.MeshStandardMaterial({
            color: 0x403838,
            flatShading: true,
            roughnessMap: globalNoiseTexture,
            roughness: 1,
            metalness: 0.1,
            reflectivity: 0, // Evitar reflejos intensos
        });

        // Generar las variantes de geometría
        const detailLevel = 2; 
        const baseGeo = new THREE.IcosahedronGeometry(1, detailLevel);
        const geometryVariants = [];

        for (let i = 0; i < this.numVariants; i++) {
            const geo = baseGeo.clone();
            const positionAttribute = geo.getAttribute('position');
            const vertex = new THREE.Vector3();
            const deformityFactor = 0.15 + Math.random() * 0.1;

            for (let j = 0; j < positionAttribute.count; j++) {
                vertex.fromBufferAttribute(positionAttribute, j);
                // Aplicar el ruido para deformar la esfera
                const noiseVal = noise(vertex.x * 1.2, vertex.y * 1.2, vertex.z * 1.2) * deformityFactor;
                vertex.multiplyScalar(1 + noiseVal);
                positionAttribute.setXYZ(j, vertex.x, vertex.y, vertex.z);
            }
            geo.computeVertexNormals();
            geometryVariants.push(geo);
        }

        // Crear el pool de asteroides reutilizando las geometrías
        for (let i = 0; i < this.poolSize; i++) {
            // Seleccionar una de las geometrías al azar
            const sharedGeo = geometryVariants[i % this.numVariants];
            
            const mesh = new THREE.Mesh(sharedGeo, asteroidMaterial);
            mesh.visible = false;
            if(this.debugging){
                this.createDebugHelper(mesh);
            }
            this.scene.add(mesh);

            this.pool.push({
                mesh: mesh,
                active: false,
                speed: 0,
                drift: new THREE.Vector3(),
                rotationSpeed: new THREE.Vector3( // Rotación aleatoria
                    (Math.random() - 0.5) * 1.5,
                    (Math.random() - 0.5) * 1.5,
                    (Math.random() - 0.5) * 1.5
                )
            });
        }
        
        // Deshechar la geometría base
        baseGeo.dispose();
    }

    initParticlePool(){
        this.particlePool = [];
        const partGeo = new THREE.IcosahedronGeometry(0.3, 0); 
        
        for(let i=0; i<1500; i++) {
            const partMat = new THREE.MeshBasicMaterial({ color: 0x666666 });
            const p = new THREE.Mesh(partGeo, partMat);
            p.visible = false;
            this.scene.add(p);
            this.particlePool.push({ 
                mesh: p, 
                active: false, 
                velocity: new THREE.Vector3(), 
                life: 0,
                scale: 1,
                isSpark: false // Distinguir partíciulas de chispa y partículas grises
            });
        }
    }

    spawn(difficulty) {
        const asteroid = this.pool.find(a => !a.active);
        if (asteroid) {
            asteroid.active = true;
            asteroid.mesh.visible = true;
            asteroid.isBig = true;

            asteroid.mesh.position.set(
                (Math.random() - 0.5) * this.spawnRange,
                (Math.random() - 0.5) * this.spawnRange,
                this.spawnZ
            );

            // Tamaño con aleatoriedad
            asteroid.baseScale = this.bigAsteroidBaseSize + (Math.random() * this.bigAsteroidBaseSize * this.sizeVariation);
            
            asteroid.speed = this.baseSpeed + (Math.random() * this.difficultySpeedIncrease * difficulty);
            asteroid.drift.set((Math.random()-0.5)*this.driftFactor, (Math.random()-0.5)*this.driftFactor, 0);
            
            asteroid.mesh.scale.set(0, 0, 0);
        }
    }

    updateActiveAsteroids(difficulty, delta, shipVelocity) {
        // Spawn de asteroides según dificultad
        const currentSpawnRate = this.baseSpawnPerSecond + (this.spawnPerSecondDifficultyIncrease * difficulty);
        const spawnInterval = 1 / currentSpawnRate;
        this.spawnTimer += delta;

        if (this.spawnTimer >= spawnInterval) {
            this.spawn(difficulty);
            this.spawnTimer = 0;
        }

        this.handleCollisions();

        for (let a of this.pool) {
            if (!a.active) continue;

            a.mesh.position.z += (a.speed) * delta;
            a.mesh.position.x += (a.drift.x - shipVelocity.x) * delta;
            a.mesh.position.y += (a.drift.y - shipVelocity.y) * delta;

            const distFromSpawn = Math.abs(a.mesh.position.z - this.spawnZ);
            const fadeFactor = THREE.MathUtils.clamp(distFromSpawn / this.fadeInDist, 0, 1);
            
            // Si es pequeño, omitimos el fade de escala para que no nazca invisible
            const currentScale = a.isBig ? (a.baseScale * fadeFactor) : a.baseScale;
            a.mesh.scale.setScalar(currentScale);

            a.mesh.rotation.x += a.rotationSpeed.x * delta;
            a.mesh.rotation.y += a.rotationSpeed.y * delta;

            // Reciclaje
            if (a.mesh.position.z > this.kilZ || Math.abs(a.mesh.position.x) > 200 || Math.abs(a.mesh.position.y) > 150) {
                a.active = false;
                a.mesh.visible = false;
            }
        }

        // Actualizar Partículas
        for(let p of this.particlePool) {
            if(!p.active) continue;
            p.mesh.position.addScaledVector(p.velocity, delta);
            
            // Las chispas decaen un poco más lento para que lleguen más lejos
            const decay = p.isSpark ? 1.0 : 1.5;
            p.life -= delta * decay;
            
            // Efecto de encogimiento por el desgaste/polvo
            p.mesh.scale.setScalar(Math.max(0.001, p.life * p.scale));
            
            if(p.life <= 0) {
                p.active = false;
                p.mesh.visible = false;
            }
        }
    }

    // Detectar impactos de láser
    checkLaserCollisions(laserPool) {
        for (let laser of laserPool.pool) {
            if (!laser.active) continue;

            for (let asteroid of this.pool) {
                if (!asteroid.active) continue;

                const zDist = Math.abs(laser.mesh.position.z - asteroid.mesh.position.z);
                if (zDist > 5) continue; 

                const dist = laser.mesh.position.distanceTo(asteroid.mesh.position);
                // Umbral de choque aumentado para los asteroides pequeños
                const hitThreshold = asteroid.isBig ? asteroid.mesh.scale.x * 1.1 : asteroid.mesh.scale.x * 1.3;

                if (dist < hitThreshold) {
                    // Ha golpeado
                    this.explode(asteroid.mesh.position, asteroid.isBig ? 60 : 25);
                    
                    if (asteroid.isBig) {
                        this.fragmentAsteroid(asteroid); // Si es grande se divide en pequeños
                    }

                    asteroid.active = false;
                    asteroid.mesh.visible = false;
                    laser.despawn();
                    break; 
                }
            }
        }
    }

    handleCollisions() {
        for (let i = 0; i < this.pool.length; i++) {
            const a = this.pool[i];
            if (!a.active || a.mesh.position.z < -250) continue; 

            for (let j = i + 1; j < this.pool.length; j++) {
                const b = this.pool[j];
                if (!b.active || b.mesh.position.z < -250) continue;

                const dist = a.mesh.position.distanceTo(b.mesh.position);
                const minEdge = (a.mesh.scale.x + b.mesh.scale.x) * 0.7;

                if (dist < minEdge) {
                    this.processHit(a, b);
                }
            }
        }
    }

    processHit(astA, astB) {
        // Punto medio del impacto para centrar la explosión
        const impactPoint = new THREE.Vector3()
            .copy(astA.mesh.position)
            .add(astB.mesh.position)
            .multiplyScalar(0.5);

        this.explode(impactPoint, 60);
        
        // Procesamos asteroide A
        if (astA.isBig) this.fragmentAsteroid(astA);
        astA.active = false;
        astA.mesh.visible = false;

        // Procesamos asteroide B
        if (astB.isBig) this.fragmentAsteroid(astB);
        astB.active = false;
        astB.mesh.visible = false;
    }

    // Método para crear la explosión de escombros
    explode(position, count = 15) {

        // Sonido (lanzar evento)
        GameEvents.dispatchEvent({ 
            type: 'play_explosion', 
            position: position
        });

        let spawned = 0;
        // Crear partículas
        for(let p of this.particlePool) {
            if(!p.active) {
                this.spawnParticle(p, position);
                spawned++;
                if(spawned >= count) break;
            }
        }

        // Forzar reciclaje de partículas activas si faltan
        if (spawned < count) {
            for(let p of this.particlePool) {
                // Si está activa, la reiniciamos para la nueva explosión
                if(p.active) {
                    this.spawnParticle(p, position);
                    spawned++;
                    if(spawned >= count) break;
                }
            }
        }
    }

    spawnParticle(p, position) {
    p.active = true;
    p.mesh.visible = true;
    p.mesh.position.copy(position);
    
    // 70% color roca 30% chispas
    if (Math.random() > 0.3) {
        p.isSpark = false;
        
        // Partículas grises con variaciones aleatorias
        const lightness = Math.random() * 0.1;
        this.tempColor.setHSL(0, 0.1, lightness);
        p.mesh.material.color.copy(this.tempColor);
        p.scale = 1.5 + Math.random() * 2.5; 
        p.velocity.set((Math.random()-0.5)*20, (Math.random()-0.5)*20, (Math.random()-0.5)*20);
        p.life = 1.2;
    } else {
        p.isSpark = true;

        // Partículas naranjas con variaciones aleatorias
        const hue = Math.random() * 0.16; 
        const saturation = 0.7 + Math.random() * 0.2; 
        const lightness = 0.1 + Math.random() * 0.25; 
        this.tempColor.setHSL(hue, saturation, lightness);
        p.mesh.material.color.copy(this.tempColor);
        p.scale = 0.5 + Math.random() * 0.5; 
        // Mñás rápidas que las grises
        p.velocity.set((Math.random()-0.5)*45, (Math.random()-0.5)*45, (Math.random()-0.5)*45);
        p.life = 1.5; 
    }
    
    p.mesh.scale.setScalar(p.scale);
}

    fragmentAsteroid(asteroid) {
        const numFragments = 2 + Math.floor(Math.random()*2); 
        const parentVelocity = new THREE.Vector3(asteroid.drift.x, asteroid.drift.y, asteroid.speed);
        
        // Calculamos el paso angular para repartir los fragmentos en un círculo
        const angleStep = (Math.PI * 2) / numFragments;
        const offset = Math.random() * Math.PI; // Rotación aleatoria del grupo

        for (let k = 0; k < numFragments; k++) {
            // dirección aleatoria de explosión
            const angle = offset + (k * angleStep);
            const dir = new THREE.Vector3(
                Math.cos(angle),
                Math.sin(angle),
                (Math.random() - 0.5) // Pequeña dispersión en Z
            ).normalize();

            // Aplicamos el rango de fuerza (mínimo 40%)
            const impulse = new THREE.Vector3(
                dir.x * (8 + Math.random() * 8),
                dir.y * (8 + Math.random() * 8),
                dir.z * (6 + Math.random() * 6)
            );
            
            this.spawnFragment(asteroid.mesh.position, parentVelocity, impulse);
        }
    }

    spawnFragment(pos, parentVel, impulse) {
        const asteroid = this.pool.find(a => !a.active);
        if (asteroid) {
            asteroid.active = true;
            asteroid.mesh.visible = true;
            asteroid.isBig = false;

            // Mover un poco el nuevo asteroide en su dirección velocidad para que no choquen nada más aparecer
            // Usamos el vector de impulso para separarlos radialmente desde el centro
            asteroid.mesh.position.copy(pos).addScaledVector(impulse, 0.5);
            
            asteroid.baseScale = this.smallAsteroidBaseSize + (Math.random() * this.smallAsteroidBaseSize * this.sizeVariation); 
            
            // Variamos un poco la velocidad base para que no parezcan un bloque sólido
            const speedVariation = 0.8 + Math.random() * 0.4;
            
            // Sumamos la velocidad del padre (inercia) al impulso (explosión)
            asteroid.speed = (parentVel.z + impulse.z) * speedVariation;
            asteroid.drift.x = (parentVel.x + impulse.x) * speedVariation;
            asteroid.drift.y = (parentVel.y + impulse.y) * speedVariation;

            asteroid.mesh.scale.setScalar(asteroid.baseScale);
            
            asteroid.rotationSpeed.set(
                (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 6
            );
        }
    }

    createDebugHelper(asteroidMesh) {
        // Radio de hitbox un poco menor
        const debugGeo = new THREE.SphereGeometry(0.95, 8, 8);
        const debugMat = new THREE.MeshBasicMaterial({ 
            color: 0xcc0000, 
            wireframe: true,
            transparent: true,
            opacity: 0.05,
            depthTest: false // Para verla siempre por encima de la roca
        });

        const helper = new THREE.Mesh(debugGeo, debugMat);
        
        // La añadimos como hija del asteroide
        asteroidMesh.add(helper);
    }
}