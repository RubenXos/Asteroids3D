import * as THREE from 'three';

export class MyCamera {
    constructor(fov, aspect, near, far) {
        this.threeCamera = new THREE.PerspectiveCamera(fov, aspect, near, far);
        
        // Configuración
        this.cameraOffset = new THREE.Vector3(0, 4, 15);
        this.cameraTarget = new THREE.Vector3(0, 0, 0);
        this.cameraLerp = 0.004; 
        
        // Estado inicial
        this.threeCamera.position.copy(this.cameraOffset);
        
        // Variables de Shake
        this.shakeIntensity = 0;
        this.shakeDuration = 0;

        // Variables de Órbita (para Game Over)
        this.cameraOrbitAngle = 0;
        this.cameraOrbitDist = 0;
        this.cameraCurrentY = 0;
        this.orbitSpeedFactor = 0;
    }

    // Vibrar camara
    applyShake(intensity, duration) {
        this.shakeIntensity = intensity;
        this.shakeDuration = duration;
    }

    // Actualización de camara in-game
    update(shipSpeed, delta) {
        // Posición base + desplazamiento hacia dónde apunta la nave
        const targetX = this.cameraOffset.x + (shipSpeed.x * 0.3); 
        const targetY = this.cameraOffset.y + (shipSpeed.y * 0.3);

        this.threeCamera.position.x = THREE.MathUtils.lerp(this.threeCamera.position.x, targetX, 0.1);
        this.threeCamera.position.y = THREE.MathUtils.lerp(this.threeCamera.position.y, targetY, 0.1);

        // Aplicar shake si toca
        if (this.shakeDuration > 0) {
            this.threeCamera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
            this.threeCamera.position.y += (Math.random() - 0.5) * this.shakeIntensity;
            this.shakeDuration -= delta;
        }

        // Suavizado del LookAt
        this.cameraTarget.x = shipSpeed.x * 2;
        this.cameraTarget.y = shipSpeed.y * 1.4;
        this.cameraTarget.z = -20; 

        const startRotation = this.threeCamera.quaternion.clone();
        this.threeCamera.lookAt(this.cameraTarget);
        const targetRotation = this.threeCamera.quaternion.clone();

        this.threeCamera.quaternion.copy(startRotation);
        this.threeCamera.quaternion.slerp(targetRotation, this.cameraLerp);
    }

    // Inicializa los valores para la rotación de muerte
    initOrbit(impactPoint) {
        const dx = this.threeCamera.position.x - impactPoint.x;
        const dz = this.threeCamera.position.z - impactPoint.z;
        
        this.cameraOrbitAngle = Math.atan2(dz, dx);
        this.cameraOrbitDist = Math.sqrt(dx * dx + dz * dz);
        this.cameraCurrentY = this.threeCamera.position.y;
        this.orbitSpeedFactor = 0; // Resetear al morir
    }

    updateOrbit(impactPoint, delta) {
        // Acelerar el factor de velocidad poco a poco
        this.orbitSpeedFactor = THREE.MathUtils.lerp(this.orbitSpeedFactor, 1, 0.01);
        
        // Aplicar el factor a la rotación
        const maxRotationSpeed = 0.4; 
        this.cameraOrbitAngle += delta * (maxRotationSpeed * this.orbitSpeedFactor); 

        // Interpolaciones suaves de distancia y altura
        this.cameraOrbitDist = THREE.MathUtils.lerp(this.cameraOrbitDist, 20, 0.01);
        const targetY = impactPoint.y + 4;
        this.cameraCurrentY = THREE.MathUtils.lerp(this.threeCamera.position.y, targetY, 0.02);

        this.threeCamera.position.x = impactPoint.x + Math.cos(this.cameraOrbitAngle) * this.cameraOrbitDist;
        this.threeCamera.position.z = impactPoint.z + Math.sin(this.cameraOrbitAngle) * this.cameraOrbitDist;
        this.threeCamera.position.y = this.cameraCurrentY;
        
        this.threeCamera.lookAt(impactPoint);
    }

    onResize(width, height) {
        this.threeCamera.aspect = width / height;
        this.threeCamera.updateProjectionMatrix();
    }
}