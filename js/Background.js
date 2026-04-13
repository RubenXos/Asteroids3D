import * as THREE from 'three';

class Background {
    constructor(scene, count = 2000) {
        this.scene = scene;
        this.count = count;
        
        this.SETTINGS = {
            baseForwardSpeed: 45,   // Flujo constante de avance
            spawnZ: -1000,
            killZ: 500,
            fadeInDist: 150,
            fadeOutDist: 200,
            outwardForce: 0.6,     // Expansión radial
            parallaxFactor: 0.5    // Factor pequeño
        };

        this.init();
    }

    // Reiniciar estrella
    resetStar(i, isInitial = false) {
        const positions = this.stars.geometry.attributes.position.array;
        const colors = this.stars.geometry.attributes.color.array;
        const s = this.SETTINGS;

        const range = 800; 
        let x = (Math.random() - 0.5) * range;
        let y = (Math.random() - 0.5) * range;
        
        let z = isInitial 
            ? Math.random() * (s.killZ - s.spawnZ) + s.spawnZ 
            : s.spawnZ;

        // Túnel de seguridad central (que no pasen estrellas demasiado cerca de la nave)
        const minRadius = 80;
        const currentRadius = Math.sqrt(x * x + y * y);
        if (currentRadius < minRadius) {
            const factor = minRadius / (currentRadius || 1);
            x *= factor;
            y *= factor;
        }

        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;

        const dist = Math.sqrt(x * x + y * y) || 1;
        this.baseDirections[i * 2] = x / dist;
        this.baseDirections[i * 2 + 1] = y / dist;

        this.velocities[i] = 5 + Math.random() * 15; 
        this.baseSizes[i] = 0.5 + Math.random() * 1.5;
    }

    // Inicializar pool
    init() {
        const geometry = new THREE.BufferGeometry();
        
        const canvas = document.createElement('canvas');
        canvas.width = 32; canvas.height = 32;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, 'white');
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 32, 32);
        const texture = new THREE.CanvasTexture(canvas);

        const material = new THREE.PointsMaterial({
            vertexColors: true,
            map: texture,
            transparent: true,
            sizeAttenuation: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            size: 2.2
        });

        const positions = new Float32Array(this.count * 3);
        const colors = new Float32Array(this.count * 3);
        this.velocities = new Float32Array(this.count);
        this.baseDirections = new Float32Array(this.count * 2);
        this.baseSizes = new Float32Array(this.count);

        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        this.stars = new THREE.Points(geometry, material);

        for (let i = 0; i < this.count; i++) {
            this.resetStar(i, true);
        }

        this.scene.add(this.stars);
    }

    // Actualizar estrellas
    update(delta, shipVelocity, isFrozen = false) {
        const posAttr = this.stars.geometry.attributes.position;
        const colAttr = this.stars.geometry.attributes.color;
        const s = this.SETTINGS;

        for (let i = 0; i < this.count; i++) {
            const i3 = i * 3;
            
            if (!isFrozen) {
                // Avanze en Z
                const speedZ = (s.baseForwardSpeed + this.velocities[i]) * delta;
                posAttr.array[i3 + 2] += speedZ;

                // Expansión radial para efecto tunel
                posAttr.array[i3] += this.baseDirections[i * 2] * s.outwardForce * speedZ;
                posAttr.array[i3 + 1] += this.baseDirections[i * 2 + 1] * s.outwardForce * speedZ;

                // Efecto paralaje (las estrellas se mueven un poco cuando se mueve la nave)
                posAttr.array[i3] -= shipVelocity.x * s.parallaxFactor * delta * 10;
                posAttr.array[i3 + 1] -= shipVelocity.y * s.parallaxFactor * delta * 10;
            }

            // Fade in y out
            const z = posAttr.array[i3 + 2];
            let opacity = 1;
            
            const distFromSpawn = z - s.spawnZ;
            if (distFromSpawn < s.fadeInDist) {
                opacity = THREE.MathUtils.smoothstep(distFromSpawn, 0, s.fadeInDist);
            }
            
            const distToKill = s.killZ - z;
            if (distToKill < s.fadeOutDist) {
                opacity *= THREE.MathUtils.smoothstep(distToKill, 0, s.fadeOutDist);
            }

            colAttr.array[i3] = colAttr.array[i3 + 1] = colAttr.array[i3 + 2] = opacity;

            if (z > s.killZ) {
                this.resetStar(i, false);
            }
        }

        posAttr.needsUpdate = true;
        colAttr.needsUpdate = true;
    }
}

export { Background };