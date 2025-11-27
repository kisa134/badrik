import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

class BadrikGame {
    constructor() {
        this.selectedSkin = 'white';
        this.textureLoader = new THREE.TextureLoader();
        this.loader = new GLTFLoader();
        
        // Three.js
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.clock = new THREE.Clock();
        
        // Персонаж
        this.dog = null;
        this.mixer = null;
        this.animations = {};
        this.currentAction = null;
        this.currentAnimName = '';
        
        // Компаньон - летучая мышь
        this.bat = null;
        this.batMixer = null;
        this.batAngle = 0;
        
        // Сундук
        this.chest = null;
        this.chestMixer = null;
        this.chestAnimations = {};
        this.chestOpen = false;
        this.nearChest = false;
        
        // Меню
        this.menuScene = null;
        this.menuCamera = null;
        this.menuRenderer = null;
        this.menuDog = null;
        this.menuMixer = null;
        this.isInMenu = true;

        // Камера
        this.cameraAngleX = Math.PI;
        this.cameraAngleY = 0.4;
        this.cameraDistance = 4;
        
        // Управление
        this.keys = {};
        this.mouseButtons = { left: false, right: false };
        this.lastMouseX = 0;
        this.lastMouseY = 0;
        
        // Состояние
        this.state = 'idle';
        this.walkSpeed = 1.5;
        this.runSpeed = 4;
        
        // Прыжок
        this.isJumping = false;
        this.velocityY = 0;
        this.gravity = -15;
        this.jumpForce = 5;
        this.groundY = 0.15; // Чуть выше чтобы стоять на траве
        
        // Мобильное управление
        this.isMobile = /Android|iPhone|iPad|iPod|Opera Mini|IEMobile|WPDesktop/i.test(navigator.userAgent);
        this.joystickData = { active: false, x: 0, y: 0 };
        this.touchCameraData = { active: false, lastX: 0, lastY: 0 };
        
        // Текстуры
        this.textures = {};
        this.textureMap = {
            'white': 'frenchbulldog.texture.white.001.png',
            'fawn': 'frenchbulldog.texture.fawn.001.png',
            'blackpied': 'frenchbulldog.texture.blackpied.001.png'
        };
        
        this.init();
    }
    
    init() {
        // Предзагрузка текстур
        for (const [key, path] of Object.entries(this.textureMap)) {
            const tex = this.textureLoader.load(path);
            tex.flipY = false;
            tex.colorSpace = THREE.SRGBColorSpace;
            this.textures[key] = tex;
        }
        
        this.initMenuScene();
        this.initMenuUI();
        this.animateMenu();
    }

    
    // ==================== МЕНЮ НА ВЕСЬ ЭКРАН ====================
    
    initMenuScene() {
        this.menuScene = new THREE.Scene();
        this.menuScene.background = new THREE.Color(0x1a1a2e);
        
        // Камера - крупный план морды
        this.menuCamera = new THREE.PerspectiveCamera(40, window.innerWidth / window.innerHeight, 0.1, 100);
        this.menuCamera.position.set(0, 0.25, 0.9);
        this.menuCamera.lookAt(0, 0.15, 0);
        
        // Рендерер на весь экран
        const canvas = document.getElementById('menuCanvas');
        this.menuRenderer = new THREE.WebGLRenderer({ canvas, antialias: true });
        this.menuRenderer.setSize(window.innerWidth, window.innerHeight);
        this.menuRenderer.shadowMap.enabled = true;
        
        // Освещение
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
        keyLight.position.set(2, 3, 3);
        this.menuScene.add(keyLight);
        
        const fillLight = new THREE.DirectionalLight(0x8888ff, 0.4);
        fillLight.position.set(-2, 1, 2);
        this.menuScene.add(fillLight);
        
        const rimLight = new THREE.DirectionalLight(0xffc864, 0.6);
        rimLight.position.set(0, 2, -2);
        this.menuScene.add(rimLight);
        
        this.menuScene.add(new THREE.AmbientLight(0xffffff, 0.3));
        
        // Загружаем бульдога
        this.loadMenuDog();
        
        // Resize
        window.addEventListener('resize', () => {
            if (this.isInMenu) {
                this.menuCamera.aspect = window.innerWidth / window.innerHeight;
                this.menuCamera.updateProjectionMatrix();
                this.menuRenderer.setSize(window.innerWidth, window.innerHeight);
            }
        });
    }

    
    loadMenuDog() {
        this.loader.load('bulldog.glb', (gltf) => {
            this.menuDog = gltf.scene;
            this.menuDog.scale.set(1, 1, 1);
            this.menuDog.position.set(0, 0, 0);
            this.menuDog.rotation.y = 0; // Лицом к камере (морда вперёд по Z+)
            
            this.applyTextureToModel(this.menuDog, 'white');
            this.menuScene.add(this.menuDog);
            
            // Анимация idle
            if (gltf.animations.length > 0) {
                this.menuMixer = new THREE.AnimationMixer(this.menuDog);
                const idleClip = gltf.animations.find(c => c.name.includes('idle_A_0'));
                if (idleClip) {
                    this.menuMixer.clipAction(idleClip).play();
                }
            }
        });
    }
    
    applyTextureToModel(model, skinName) {
        const texture = this.textures[skinName];
        if (!texture) return;
        
        model.traverse((child) => {
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.material = new THREE.MeshStandardMaterial({
                    map: texture,
                    roughness: 0.8,
                    metalness: 0.1
                });
            }
        });
    }

    
    initMenuUI() {
        const skinButtons = document.querySelectorAll('.skin-btn');
        const startButton = document.getElementById('startGame');
        
        // Белый выбран по умолчанию
        skinButtons[0].classList.add('selected');
        startButton.disabled = false;
        
        skinButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                skinButtons.forEach(b => b.classList.remove('selected'));
                btn.classList.add('selected');
                this.selectedSkin = btn.dataset.skin;
                
                // Меняем текстуру
                if (this.menuDog) {
                    this.applyTextureToModel(this.menuDog, this.selectedSkin);
                }
            });
        });
        
        startButton.addEventListener('click', () => this.startGame());
    }
    
    animateMenu() {
        if (!this.isInMenu) return;
        requestAnimationFrame(() => this.animateMenu());
        
        const delta = this.clock.getDelta();
        
        if (this.menuMixer) this.menuMixer.update(delta);
        
        // Лёгкое покачивание
        if (this.menuDog) {
            this.menuDog.rotation.y = Math.sin(Date.now() * 0.0008) * 0.15;
        }
        
        this.menuRenderer.render(this.menuScene, this.menuCamera);
    }

    
    // ==================== ИГРА ====================
    
    startGame() {
        this.isInMenu = false;
        document.getElementById('menu').style.display = 'none';
        document.getElementById('gameContainer').style.display = 'block';
        
        this.initThreeJS();
        this.setupLights();
        this.createWorld();
        this.loadDog();
        this.setupInput();
        this.animate();
    }
    
    initThreeJS() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x87ceeb);
        this.scene.fog = new THREE.Fog(0x87ceeb, 30, 100);
        
        const canvas = document.getElementById('gameCanvas');
        this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
        
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        
        window.addEventListener('resize', () => {
            if (!this.isInMenu) {
                this.camera.aspect = window.innerWidth / window.innerHeight;
                this.camera.updateProjectionMatrix();
                this.renderer.setSize(window.innerWidth, window.innerHeight);
            }
        });
    }

    
    setupLights() {
        const sun = new THREE.DirectionalLight(0xffffff, 1.2);
        sun.position.set(30, 50, 30);
        sun.castShadow = true;
        sun.shadow.camera.left = -20;
        sun.shadow.camera.right = 20;
        sun.shadow.camera.top = 20;
        sun.shadow.camera.bottom = -20;
        sun.shadow.mapSize.width = 2048;
        sun.shadow.mapSize.height = 2048;
        this.scene.add(sun);
        
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.4));
        this.scene.add(new THREE.HemisphereLight(0x87ceeb, 0x3d5c3d, 0.5));
    }
    
    createWorld() {
        // Загружаем красивый хаб из отдельных моделей
        
        // Земля - поляна
        this.loader.load('models/ground.glb', (gltf) => {
            const ground = gltf.scene;
            ground.receiveShadow = true;
            this.scene.add(ground);
        });
        
        // Ёлки по кругу
        const pinePositions = [
            {x: 15, z: 0}, {x: -15, z: 0}, {x: 0, z: 15}, {x: 0, z: -15},
            {x: 12, z: 12}, {x: -12, z: 12}, {x: 12, z: -12}, {x: -12, z: -12},
            {x: 18, z: 8}, {x: -18, z: 8}, {x: 18, z: -8}, {x: -18, z: -8}
        ];
        
        this.loader.load('models/pine.glb', (gltf) => {
            pinePositions.forEach((pos, i) => {
                const pine = gltf.scene.clone();
                pine.position.set(pos.x, 0, pos.z);
                pine.scale.set(0.8 + Math.random() * 0.4, 0.8 + Math.random() * 0.4, 0.8 + Math.random() * 0.4);
                pine.rotation.y = Math.random() * Math.PI * 2;
                pine.castShadow = true;
                this.scene.add(pine);
            });
        });
        
        // Костёр в центре
        this.loader.load('models/campfire.glb', (gltf) => {
            const fire = gltf.scene;
            fire.position.set(0, 0, 0);
            fire.scale.set(1.5, 1.5, 1.5);
            fire.castShadow = true;
            this.scene.add(fire);
        });
        
        // Грибы
        const mushroomPositions = [
            {x: 5, z: 8}, {x: -6, z: 7}, {x: 8, z: -5}, {x: -7, z: -8}
        ];
        this.loader.load('models/mushrooms.glb', (gltf) => {
            mushroomPositions.forEach(pos => {
                const mush = gltf.scene.clone();
                mush.position.set(pos.x, 0, pos.z);
                mush.scale.set(0.6, 0.6, 0.6);
                mush.rotation.y = Math.random() * Math.PI * 2;
                this.scene.add(mush);
            });
        });
        
        // Указатель
        this.loader.load('models/signpost.glb', (gltf) => {
            const sign = gltf.scene;
            sign.position.set(-5, 0, -3);
            sign.scale.set(1, 1, 1);
            sign.rotation.y = Math.PI / 4;
            this.scene.add(sign);
        });
        
        // Камни
        const rockPositions = [
            {x: 10, z: 5}, {x: -8, z: -6}, {x: 6, z: -10}
        ];
        this.loader.load('models/rocks.glb', (gltf) => {
            rockPositions.forEach(pos => {
                const rock = gltf.scene.clone();
                rock.position.set(pos.x, 0, pos.z);
                rock.scale.set(0.5 + Math.random() * 0.3, 0.5 + Math.random() * 0.3, 0.5 + Math.random() * 0.3);
                rock.rotation.y = Math.random() * Math.PI * 2;
                this.scene.add(rock);
            });
        });
        
        // Пеньки
        this.loader.load('models/stump.glb', (gltf) => {
            const stump = gltf.scene;
            stump.position.set(8, 0, 3);
            stump.scale.set(0.8, 0.8, 0.8);
            this.scene.add(stump);
        });
        
        // СУНДУК (интерактивный!)
        this.loader.load('models/chest.glb', (gltf) => {
            this.chest = gltf.scene;
            this.chest.position.set(5, 0, -5);
            this.chest.scale.set(1, 1, 1);
            this.chest.rotation.y = -Math.PI / 4;
            this.scene.add(this.chest);
            
            // Миксер для анимации сундука
            if (gltf.animations && gltf.animations.length > 0) {
                this.chestMixer = new THREE.AnimationMixer(this.chest);
                this.chestAnimations = {};
                gltf.animations.forEach(clip => {
                    this.chestAnimations[clip.name] = this.chestMixer.clipAction(clip);
                });
                this.chestOpen = false;
                console.log('📦 Сундук с анимациями:', Object.keys(this.chestAnimations));
            }
        });
        
        console.log('🏠 Хаб загружается...');
    }
    
    loadDog() {
        this.loader.load('bulldog.glb', (gltf) => {
            this.dog = gltf.scene;
            this.dog.scale.set(1, 1, 1);
            this.dog.position.set(0, 0.15, 0); // Стоит на траве
            
            this.applyTextureToModel(this.dog, this.selectedSkin);
            this.scene.add(this.dog);
            this.setupAnimations(gltf);
            
            // Загружаем компаньона после собаки
            this.loadBat();
        });
    }
    
    loadBat() {
        // Загружаем текстуру мыши
        const batTexture = new THREE.TextureLoader().load('textures/monster_bat_001A.png');
        batTexture.flipY = false;
        
        this.loader.load('bat.glb', (gltf) => {
            this.bat = gltf.scene;
            this.bat.scale.set(0.3, 0.3, 0.3);
            
            // Применяем текстуру
            this.bat.traverse((child) => {
                if (child.isMesh) {
                    child.material = new THREE.MeshStandardMaterial({
                        map: batTexture,
                        side: THREE.DoubleSide
                    });
                }
            });
            
            this.scene.add(this.bat);
            
            // Анимация полёта
            if (gltf.animations && gltf.animations.length > 0) {
                this.batMixer = new THREE.AnimationMixer(this.bat);
                const flyClip = gltf.animations.find(c => c.name.includes('idle_bat'));
                if (flyClip) {
                    this.batMixer.clipAction(flyClip).play();
                    console.log('🦇 Мышь с текстурой!');
                }
            }
        });
    }

    
    setupAnimations(gltf) {
        if (!gltf.animations || gltf.animations.length === 0) return;
        
        this.mixer = new THREE.AnimationMixer(this.dog);
        gltf.animations.forEach((clip) => {
            this.animations[clip.name] = this.mixer.clipAction(clip);
        });
        
        this.playAnimation('idle_A_0');
    }
    
    playAnimation(name, loop = true, crossfade = 0.3) {
        const action = this.animations[name];
        if (!action || this.currentAnimName === name) return;
        
        if (this.currentAction) this.currentAction.fadeOut(crossfade);
        
        action.reset();
        action.fadeIn(crossfade);
        action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce);
        action.clampWhenFinished = !loop;
        action.play();
        
        this.currentAction = action;
        this.currentAnimName = name;
    }
    
    setupInput() {
        window.addEventListener('keydown', (e) => {
            this.keys[e.key.toLowerCase()] = true;
            if (e.key === '1') this.toggleSit();
            if (e.key === '2') this.toggleLay();
            if (e.key === '3') this.doScratch();
            if (e.key === ' ') this.jump();
            if (e.key.toLowerCase() === 'e') this.openChest(); // E = открыть сундук
        });
        
        window.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });

        
        const canvas = this.renderer.domElement;
        
        canvas.addEventListener('mousedown', (e) => {
            if (e.button === 0) this.mouseButtons.left = true;
            if (e.button === 2) this.mouseButtons.right = true;
            this.lastMouseX = e.clientX;
            this.lastMouseY = e.clientY;
        });
        
        canvas.addEventListener('mouseup', (e) => {
            if (e.button === 0) this.mouseButtons.left = false;
            if (e.button === 2) this.mouseButtons.right = false;
        });
        
        canvas.addEventListener('mousemove', (e) => {
            if (this.mouseButtons.left || this.mouseButtons.right) {
                const dx = e.clientX - this.lastMouseX;
                const dy = e.clientY - this.lastMouseY;
                
                this.cameraAngleX -= dx * 0.005;
                this.cameraAngleY = Math.max(0.1, Math.min(1.3, this.cameraAngleY + dy * 0.005));
                
                this.lastMouseX = e.clientX;
                this.lastMouseY = e.clientY;
            }
        });
        
        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.cameraDistance = Math.max(2, Math.min(10, this.cameraDistance + e.deltaY * 0.01));
        });
        
        canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        
        // Мобильное управление
        if (this.isMobile) {
            this.createMobileControls();
        }
    }
    
    createMobileControls() {
        // Контейнер
        const controls = document.createElement('div');
        controls.id = 'mobile-controls';
        controls.innerHTML = `
            <div id="joystick-zone">
                <div id="joystick-base">
                    <div id="joystick-stick"></div>
                </div>
            </div>
            <div id="mobile-buttons">
                <button id="btn-jump">⬆️</button>
                <button id="btn-action">🐕</button>
            </div>
            <div id="camera-zone"></div>
        `;
        document.body.appendChild(controls);
        
        // Джойстик
        const joystickBase = document.getElementById('joystick-base');
        const joystickStick = document.getElementById('joystick-stick');
        const joystickZone = document.getElementById('joystick-zone');
        
        const handleJoystickMove = (clientX, clientY) => {
            const rect = joystickBase.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            
            let dx = clientX - centerX;
            let dy = clientY - centerY;
            
            const maxDist = rect.width / 2 - 15;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist > maxDist) {
                dx = dx / dist * maxDist;
                dy = dy / dist * maxDist;
            }
            
            joystickStick.style.transform = `translate(${dx}px, ${dy}px)`;
            
            this.joystickData.x = dx / maxDist;
            this.joystickData.y = -dy / maxDist; // Инвертируем Y
        };
        
        joystickZone.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.joystickData.active = true;
            handleJoystickMove(e.touches[0].clientX, e.touches[0].clientY);
        });
        
        joystickZone.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (this.joystickData.active) {
                handleJoystickMove(e.touches[0].clientX, e.touches[0].clientY);
            }
        });
        
        joystickZone.addEventListener('touchend', () => {
            this.joystickData.active = false;
            this.joystickData.x = 0;
            this.joystickData.y = 0;
            joystickStick.style.transform = 'translate(0, 0)';
        });
        
        // Кнопки
        document.getElementById('btn-jump').addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.jump();
        });
        
        document.getElementById('btn-action').addEventListener('touchstart', (e) => {
            e.preventDefault();
            if (this.state === 'sitting') {
                this.toggleSit();
            } else if (this.state === 'laying') {
                this.toggleLay();
            } else {
                this.toggleSit();
            }
        });
        
        // Зона камеры (правая часть экрана)
        const cameraZone = document.getElementById('camera-zone');
        
        cameraZone.addEventListener('touchstart', (e) => {
            e.preventDefault();
            this.touchCameraData.active = true;
            this.touchCameraData.lastX = e.touches[0].clientX;
            this.touchCameraData.lastY = e.touches[0].clientY;
        });
        
        cameraZone.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (this.touchCameraData.active) {
                const dx = e.touches[0].clientX - this.touchCameraData.lastX;
                const dy = e.touches[0].clientY - this.touchCameraData.lastY;
                
                this.cameraAngleX -= dx * 0.008;
                this.cameraAngleY = Math.max(0.1, Math.min(1.3, this.cameraAngleY + dy * 0.008));
                
                this.touchCameraData.lastX = e.touches[0].clientX;
                this.touchCameraData.lastY = e.touches[0].clientY;
            }
        });
        
        cameraZone.addEventListener('touchend', () => {
            this.touchCameraData.active = false;
        });
    }

    
    // === ДЕЙСТВИЯ ===
    
    toggleSit() {
        if (this.state === 'sitting') {
            this.state = 'idle';
            this.playAnimation('sit_A_to_walk_A', false);
            setTimeout(() => {
                if (this.state === 'idle') this.playAnimation('idle_A_0');
            }, 500);
        } else if (this.state === 'idle') {
            this.state = 'sitting';
            this.playAnimation('walk_A_to_sit_A', false);
            setTimeout(() => {
                if (this.state === 'sitting') this.playAnimation('sit_A_0');
            }, 500);
        }
    }
    
    toggleLay() {
        if (this.state === 'laying') {
            this.state = 'idle';
            this.playAnimation('idle_A_0');
        } else if (this.state === 'idle') {
            this.state = 'laying';
            this.playAnimation('layingdown_A_0');
        }
    }
    
    doScratch() {
        if (this.state === 'sitting') {
            this.playAnimation('sit_A_itch', false);
            setTimeout(() => {
                if (this.state === 'sitting') this.playAnimation('sit_A_0');
            }, 3000);
        }
    }
    
    jump() {
        // Можно прыгать только с земли и не сидя/лёжа
        if (this.isJumping) return;
        if (this.state === 'sitting' || this.state === 'laying') return;
        
        this.isJumping = true;
        this.velocityY = this.jumpForce;
        
        // Просто продолжаем текущую анимацию - выглядит естественнее
    }

    
    // === ДВИЖЕНИЕ ===
    
    updateMovement(delta) {
        if (!this.dog) return;
        if (this.state === 'sitting' || this.state === 'laying') return;
        
        // === ФИЗИКА ПРЫЖКА ===
        if (this.isJumping) {
            this.velocityY += this.gravity * delta;
            this.dog.position.y += this.velocityY * delta;
            
            // Приземление
            if (this.dog.position.y <= this.groundY) {
                this.dog.position.y = this.groundY;
                this.isJumping = false;
                this.velocityY = 0;
            }
        }
        
        // === ГОРИЗОНТАЛЬНОЕ ДВИЖЕНИЕ ===
        let moveForward = 0, moveRight = 0;
        let isMoving = false;
        
        // Клавиатура
        if (this.keys['w']) { moveForward = 1; isMoving = true; }
        if (this.keys['s']) { moveForward = -1; isMoving = true; }
        if (this.keys['a']) { moveRight = 1; isMoving = true; }
        if (this.keys['d']) { moveRight = -1; isMoving = true; }
        
        // Джойстик (мобильные)
        if (this.joystickData.active) {
            moveForward = this.joystickData.y;
            moveRight = -this.joystickData.x;
            isMoving = Math.abs(moveForward) > 0.1 || Math.abs(moveRight) > 0.1;
        }
        
        if (isMoving) {
            const len = Math.sqrt(moveForward * moveForward + moveRight * moveRight);
            moveForward /= len;
            moveRight /= len;
            
            const camDir = this.cameraAngleX + Math.PI;
            const worldX = Math.sin(camDir) * moveForward + Math.sin(camDir + Math.PI/2) * moveRight;
            const worldZ = Math.cos(camDir) * moveForward + Math.cos(camDir + Math.PI/2) * moveRight;
            
            // Скорость: Shift = ходьба, джойстик < 0.6 = ходьба
            const joystickMagnitude = Math.sqrt(this.joystickData.x ** 2 + this.joystickData.y ** 2);
            const isWalking = this.keys['shift'] || (this.joystickData.active && joystickMagnitude < 0.6);
            let speed = isWalking ? this.walkSpeed : this.runSpeed;
            if (this.isJumping) speed *= 0.7;
            
            this.dog.position.x += worldX * speed * delta;
            this.dog.position.z += worldZ * speed * delta;
            
            // Плавный поворот
            const targetAngle = Math.atan2(worldX, worldZ);
            let angleDiff = targetAngle - this.dog.rotation.y;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            this.dog.rotation.y += angleDiff * 0.15;

            
            // Анимация (только если не в прыжке)
            if (!this.isJumping) {
                if (isWalking) {
                    if (this.state !== 'walking') {
                        this.state = 'walking';
                        this.playAnimation('walk_A_0');
                    }
                } else {
                    if (this.state !== 'running') {
                        this.state = 'running';
                        this.playAnimation('run_A_0');
                    }
                }
            }
        } else {
            if (!this.isJumping && (this.state === 'walking' || this.state === 'running')) {
                this.state = 'idle';
                this.playAnimation('idle_A_0');
            }
        }
    }
    
    updateCamera() {
        if (!this.dog) return;
        
        const offset = new THREE.Vector3(
            Math.sin(this.cameraAngleX) * this.cameraDistance * Math.cos(this.cameraAngleY),
            this.cameraDistance * Math.sin(this.cameraAngleY) + 0.3,
            Math.cos(this.cameraAngleX) * this.cameraDistance * Math.cos(this.cameraAngleY)
        );
        
        const targetPos = this.dog.position.clone().add(offset);
        this.camera.position.lerp(targetPos, 0.1);
        
        const lookAt = this.dog.position.clone();
        lookAt.y += 0.25;
        this.camera.lookAt(lookAt);
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        const delta = this.clock.getDelta();
        
        if (this.mixer) this.mixer.update(delta);
        if (this.batMixer) this.batMixer.update(delta);
        if (this.chestMixer) this.chestMixer.update(delta);
        
        this.updateMovement(delta);
        this.updateBat(delta);
        this.updateChestInteraction();
        this.updateCamera();
        this.renderer.render(this.scene, this.camera);
    }
    
    updateChestInteraction() {
        if (!this.dog || !this.chest) return;
        
        const dist = this.dog.position.distanceTo(this.chest.position);
        const wasNear = this.nearChest;
        this.nearChest = dist < 2;
        
        // Показываем подсказку
        let hint = document.getElementById('chest-hint');
        if (!hint) {
            hint = document.createElement('div');
            hint.id = 'chest-hint';
            hint.innerHTML = 'Нажми <b>E</b> чтобы открыть';
            hint.style.cssText = 'position:fixed;bottom:100px;left:50%;transform:translateX(-50%);background:rgba(0,0,0,0.7);color:#fff;padding:10px 20px;border-radius:10px;font-size:16px;display:none;z-index:100;';
            document.body.appendChild(hint);
        }
        
        if (this.nearChest && !this.chestOpen) {
            hint.style.display = 'block';
        } else {
            hint.style.display = 'none';
        }
    }
    
    openChest() {
        if (!this.nearChest || this.chestOpen || !this.chestAnimations) return;
        
        // Ищем анимацию открытия
        const openAnim = Object.keys(this.chestAnimations).find(k => k.includes('open') && !k.includes('idle'));
        if (openAnim) {
            const action = this.chestAnimations[openAnim];
            action.reset();
            action.setLoop(THREE.LoopOnce);
            action.clampWhenFinished = true;
            action.play();
            this.chestOpen = true;
            
            // Звук открытия
            const sound = new Audio('Destruction/WoodenChairBarre21.mp3');
            sound.volume = 0.5;
            sound.play();
            
            console.log('📦 Сундук открыт!');
        }
    }
    
    updateBat(delta) {
        if (!this.bat || !this.dog) return;
        
        // Мышка летит сзади-сбоку от собаки
        const offsetX = -0.6; // Сбоку
        const offsetZ = -0.8; // Сзади
        const height = 0.7; // Высота
        
        // Учитываем поворот собаки
        const angle = this.dog.rotation.y;
        const worldOffsetX = Math.cos(angle) * offsetX - Math.sin(angle) * offsetZ;
        const worldOffsetZ = Math.sin(angle) * offsetX + Math.cos(angle) * offsetZ;
        
        // Покачивание
        this.batAngle += delta * 3;
        const bob = Math.sin(this.batAngle) * 0.1;
        const sway = Math.sin(this.batAngle * 0.7) * 0.05;
        
        // Целевая позиция
        const targetX = this.dog.position.x + worldOffsetX + sway;
        const targetY = this.dog.position.y + height + bob;
        const targetZ = this.dog.position.z + worldOffsetZ;
        
        // Плавное следование
        this.bat.position.x += (targetX - this.bat.position.x) * 0.08;
        this.bat.position.y += (targetY - this.bat.position.y) * 0.12;
        this.bat.position.z += (targetZ - this.bat.position.z) * 0.08;
        
        // Мышка смотрит в ту же сторону что и собака (чуть развёрнута)
        const targetRotY = this.dog.rotation.y + 0.3;
        this.bat.rotation.y += (targetRotY - this.bat.rotation.y) * 0.1;
    }
}

window.addEventListener('DOMContentLoaded', () => new BadrikGame());
