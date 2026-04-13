import * as THREE from 'three';

const _tempVector = new THREE.Vector3();

class LaserPool {
    constructor(scene) {
        this.scene = scene;
        this.pool = [];
        this.poolSize = 8; // Pool reducido (no se puede disparar mucho)
        
        this.lastFireTime = 0;
        this.fireRate = 0.4; // Tiempo mínimo entre disparos

        // Creación dináica del láser
        const geometry = new THREE.CapsuleGeometry(0.2, 1, 4, 12); 
        geometry.rotateX(Math.PI / 2); 
        
        const material = new THREE.MeshBasicMaterial({ color: 0x00ff00 });

        for (let i = 0; i < this.poolSize; i++) {
            this.pool.push(new Laser(this.scene, geometry, material));
        }
    }

    fire(cannonL, cannonR, shipRotation, currentTime) {
        // Comprobar si ha pasado suficiente tiempo desde el último disparo
        if (currentTime - this.lastFireTime < this.fireRate) return;
        
        this.lastFireTime = currentTime;

        const cannons = [cannonL, cannonR];
        let fired = 0;

        for (let i = 0; i < this.pool.length && fired < 2; i++) {
            if (!this.pool[i].active) {
                cannons[fired].getWorldPosition(_tempVector);
                this.pool[i].spawn(_tempVector, shipRotation);
                fired++;
            }
        }
    }

    update(delta) {
        for (let i = 0; i < this.pool.length; i++) {
            if (this.pool[i].active) this.pool[i].update(delta);
        }
    }
}

class Laser {
    constructor(scene, geometry, material) {
        this.active = false;
        this.speed = 80;

        this.mesh = new THREE.Mesh(geometry, material);
        // Crear con escala 0 al inicio
        this.mesh.scale.set(0, 0, 0); 
        scene.add(this.mesh);

        // Luz visible pero con intensidad 0 al principio
        this.light = new THREE.PointLight(0x00ff00, 0, 40);
        this.light.visible = true; 
        scene.add(this.light);
    }

    spawn(pos, rotation) {
        this.active = true;
        this._updateState(true, pos, rotation);
    }

    despawn() {
        this.active = false;
        this._updateState(false);
    }

    _updateState(active, pos = null, rotation = null) {
        if (active) {
            this.mesh.scale.set(1, 1, 1);
            this.light.intensity = 15;
            this.mesh.position.copy(pos);
            this.light.position.copy(pos);
            this.mesh.rotation.copy(rotation);
        } else {
            this.mesh.scale.set(0, 0, 0);
            this.light.intensity = 0;
        }
    }

    update(delta) {
        this.mesh.translateZ(-this.speed * delta);
        this.light.position.copy(this.mesh.position);
        if (this.mesh.position.z < -250) this.despawn();
    }
}

export { LaserPool };