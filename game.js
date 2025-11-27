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
        
        // Ночное небо с градиентом
        this.scene.background = new THREE.Color(0x0a0a1a);
        this.scene.fog = new THREE.FogExp2(0x0a0a1a, 0.025);
        
        const canvas = document.getElementById('gameCanvas');
        this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
        
        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 0.8;
        
        window.addEventListener('resize', () => {
            if (!this.isInMenu) {
                this.camera.aspect = window.innerWidth / window.innerHeight;
                this.camera.updateProjectionMatrix();
                this.renderer.setSize(window.innerWidth, window.innerHeight);
            }
        });
    }

    
    setupLights() {
        // Лунный свет (холодный, синеватый)
        this.moonLight = new THREE.DirectionalLight(0x4a6fa5, 0.4);
        this.moonLight.position.set(-30, 40, -20);
        this.moonLight.castShadow = true;
        this.moonLight.shadow.camera.left = -50;
        this.moonLight.shadow.camera.right = 50;
        this.moonLight.shadow.camera.top = 50;
        this.moonLight.shadow.camera.bottom = -50;
        this.moonLight.shadow.mapSize.width = 2048;
        this.moonLight.shadow.mapSize.height = 2048;
        this.moonLight.shadow.bias = -0.0001;
        this.scene.add(this.moonLight);
        
        // Мягкий ночной ambient
        this.scene.add(new THREE.AmbientLight(0x1a1a2e, 0.3));
        
        // Hemisphere: тёмно-синее небо, тёмная земля
        this.scene.add(new THREE.HemisphereLight(0x1a1a3a, 0x0a0a0a, 0.2));
        
        // Свет от костра (тёплый, оранжевый)
        this.fireLight = new THREE.PointLight(0xff6600, 2, 15);
        this.fireLight.position.set(0, 0.5, 0);
        this.fireLight.castShadow = true;
        this.scene.add(this.fireLight);
        
        // Второй свет костра для мерцания
        this.fireLight2 = new THREE.PointLight(0xff4400, 1, 10);
        this.fireLight2.position.set(0, 0.3, 0);
        this.scene.add(this.fireLight2);
        
        // Создаём небо со звёздами
        this.createStarrySky();
        
        // Создаём светлячки
        this.createFireflies();
        
        // Луна
        this.createMoon();
    }
    
    createStarrySky() {
        const starCount = 2000;
        const starGeometry = new THREE.BufferGeometry();
        const positions = new Float32Array(starCount * 3);
        const sizes = new Float32Array(starCount);
        
        for (let i = 0; i < starCount; i++) {
            const theta = Math.random() * Math.PI * 2;
            const phi = Math.random() * Math.PI * 0.5; // Только верхняя полусфера
            const r = 200;
            
            positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = r * Math.cos(phi) + 20;
            positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
            sizes[i] = Math.random() * 2 + 0.5;
        }
        
        starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        starGeometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
        
        const starMaterial = new THREE.PointsMaterial({
            color: 0xffffff,
            size: 0.5,
            transparent: true,
            opacity: 0.8,
            sizeAttenuation: true
        });
        
        this.stars = new THREE.Points(starGeometry, starMaterial);
        this.scene.add(this.stars);
    }
    
    createMoon() {
        const moonGeometry = new THREE.SphereGeometry(8, 32, 32);
        const moonMaterial = new THREE.MeshBasicMaterial({
            color: 0xffffee,
            transparent: true,
            opacity: 0.9
        });
        this.moon = new THREE.Mesh(moonGeometry, moonMaterial);
        this.moon.position.set(-80, 60, -100);
        this.scene.add(this.moon);
        
        // Свечение вокруг луны
        const glowGeometry = new THREE.SphereGeometry(12, 32, 32);
        const glowMaterial = new THREE.MeshBasicMaterial({
            color: 0x4a6fa5,
            transparent: true,
            opacity: 0.1,
            side: THREE.BackSide
        });
        const moonGlow = new THREE.Mesh(glowGeometry, glowMaterial);
        moonGlow.position.copy(this.moon.position);
        this.scene.add(moonGlow);
    }
    
    createFireflies() {
        this.fireflies = [];
        const fireflyCount = 50;
        
        for (let i = 0; i < fireflyCount; i++) {
            const geometry = new THREE.SphereGeometry(0.03, 8, 8);
            const material = new THREE.MeshBasicMaterial({
                color: 0xffff88,
                transparent: true,
                opacity: 0
            });
            
            const firefly = new THREE.Mesh(geometry, material);
            firefly.position.set(
                (Math.random() - 0.5) * 40,
                Math.random() * 3 + 0.5,
                (Math.random() - 0.5) * 40
            );
            
            // Добавляем свет к каждому светлячку
            const light = new THREE.PointLight(0xffff88, 0, 2);
            firefly.add(light);
            
            this.fireflies.push({
                mesh: firefly,
                light: light,
                phase: Math.random() * Math.PI * 2,
                speed: 0.5 + Math.random() * 1,
                baseY: firefly.position.y,
                glowPhase: Math.random() * Math.PI * 2
            });
            
            this.scene.add(firefly);
        }
    }
    
    createWorld() {
        // === ПЛОТНЫЙ НОЧНОЙ ЛЕС ===
        
        // Большая лесная поляна
        const groundGeometry = new THREE.CircleGeometry(60, 64);
        const groundMaterial = new THREE.MeshStandardMaterial({
            color: 0x1a2f1a,
            roughness: 0.9
        });
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
        
        // Генерируем МНОГО деревьев кольцами
        this.loader.load('models/pine.glb', (gltf) => {
            const treePositions = [];
            
            // Внутреннее кольцо (редкие деревья у поляны)
            for (let i = 0; i < 16; i++) {
                const angle = (i / 16) * Math.PI * 2 + Math.random() * 0.3;
                const r = 12 + Math.random() * 3;
                treePositions.push({
                    x: Math.cos(angle) * r,
                    z: Math.sin(angle) * r,
                    scale: 1.5 + Math.random() * 0.5
                });
            }
            
            // Среднее кольцо (плотнее)
            for (let i = 0; i < 28; i++) {
                const angle = (i / 28) * Math.PI * 2 + Math.random() * 0.2;
                const r = 18 + Math.random() * 4;
                treePositions.push({
                    x: Math.cos(angle) * r,
                    z: Math.sin(angle) * r,
                    scale: 2 + Math.random() * 1
                });
            }
            
            // Внешнее кольцо (очень плотно, закрывает горизонт)
            for (let i = 0; i < 50; i++) {
                const angle = (i / 50) * Math.PI * 2 + Math.random() * 0.15;
                const r = 28 + Math.random() * 8;
                treePositions.push({
                    x: Math.cos(angle) * r,
                    z: Math.sin(angle) * r,
                    scale: 2.5 + Math.random() * 1.5
                });
            }
            
            // Дальний ряд (силуэты)
            for (let i = 0; i < 70; i++) {
                const angle = (i / 70) * Math.PI * 2 + Math.random() * 0.1;
                const r = 40 + Math.random() * 15;
                treePositions.push({
                    x: Math.cos(angle) * r,
                    z: Math.sin(angle) * r,
                    scale: 3 + Math.random() * 2
                });
            }
            
            // Создаём деревья
            treePositions.forEach(pos => {
                const pine = gltf.scene.clone();
                pine.position.set(pos.x, 0, pos.z);
                pine.scale.set(pos.scale, pos.scale, pos.scale);
                pine.rotation.y = Math.random() * Math.PI * 2;
                pine.traverse(child => {
                    if (child.isMesh) {
                        child.castShadow = true;
                        child.receiveShadow = true;
                    }
                });
                this.scene.add(pine);
            });
            
            console.log(`🌲 Загружено ${treePositions.length} деревьев!`);
        });
        
        // Костёр в центре поляны
        this.loader.load('models/campfire.glb', (gltf) => {
            const fire = gltf.scene;
            fire.position.set(0, 0, 0);
            fire.scale.set(2, 2, 2);
            fire.castShadow = true;
            this.scene.add(fire);
            
            // Создаём частицы огня
            this.createFireParticles();
        });
        
        // Грибы вокруг
        const mushroomPositions = [
            {x: 5, z: 8}, {x: -6, z: 7}, {x: 8, z: -5}, {x: -7, z: -8},
            {x: 3, z: -9}, {x: -4, z: 6}, {x: 9, z: 2}, {x: -8, z: -3}
        ];
        this.loader.load('models/mushrooms.glb', (gltf) => {
            mushroomPositions.forEach(pos => {
                const mush = gltf.scene.clone();
                mush.position.set(pos.x, 0, pos.z);
                mush.scale.set(0.4 + Math.random() * 0.3, 0.4 + Math.random() * 0.3, 0.4 + Math.random() * 0.3);
                mush.rotation.y = Math.random() * Math.PI * 2;
                this.scene.add(mush);
            });
        });
        
        // Камни
        const rockPositions = [
            {x: 10, z: 5}, {x: -8, z: -6}, {x: 6, z: -10},
            {x: -5, z: 9}, {x: 7, z: 7}, {x: -9, z: 4}
        ];
        this.loader.load('models/rocks.glb', (gltf) => {
            rockPositions.forEach(pos => {
                const rock = gltf.scene.clone();
                rock.position.set(pos.x, 0, pos.z);
                const s = 0.3 + Math.random() * 0.4;
                rock.scale.set(s, s, s);
                rock.rotation.y = Math.random() * Math.PI * 2;
                this.scene.add(rock);
            });
        });
        
        // Пеньки для сидения
        const stumpPositions = [
            {x: 4, z: 3}, {x: -3, z: 4}, {x: 3, z: -4}
        ];
        this.loader.load('models/stump.glb', (gltf) => {
            stumpPositions.forEach(pos => {
                const stump = gltf.scene.clone();
                stump.position.set(pos.x, 0, pos.z);
                stump.scale.set(0.6, 0.6, 0.6);
                stump.rotation.y = Math.random() * Math.PI * 2;
                this.scene.add(stump);
            });
        });
        
        console.log('🌙 Ночной лес загружается...');
    }
    
    createFireParticles() {
        // Частицы огня
        this.fireParticles = [];
        const particleCount = 30;
        
        for (let i = 0; i < particleCount; i++) {
            const geometry = new THREE.SphereGeometry(0.05 + Math.random() * 0.05, 8, 8);
            const material = new THREE.MeshBasicMaterial({
                color: Math.random() > 0.5 ? 0xff6600 : 0xffaa00,
                transparent: true,
                opacity: 0.8
            });
            
            const particle = new THREE.Mesh(geometry, material);
            particle.position.set(
                (Math.random() - 0.5) * 0.5,
                Math.random() * 0.5,
                (Math.random() - 0.5) * 0.5
            );
            
            this.fireParticles.push({
                mesh: particle,
                velocity: 0.5 + Math.random() * 1,
                life: Math.random()
            });
            
            this.scene.add(particle);
        }
    }
    
    loadDog() {
        this.loader.load('bulldog.glb', (gltf) => {
            this.dog = gltf.scene;
            this.dog.scale.set(1, 1, 1);
            // Появляется на краю леса, далеко от костра
            this.dog.position.set(-10, 0.15, -8);
            this.dog.rotation.y = Math.PI / 4; // Смотрит в сторону костра
            
            this.applyTextureToModel(this.dog, this.selectedSkin);
            this.scene.add(this.dog);
            this.setupAnimations(gltf);
            
            // Показываем подсказку
            setTimeout(() => {
                this.showNotification('🌙 Найди источник света в темноте...');
            }, 2000);
            
            // Мышь сидит у костра
            this.loadBatAtCampfire();
        });
    }
    
    loadBatAtCampfire() {
        // Мышь сидит у костра, одинокая и грустная
        const batTexture = new THREE.TextureLoader().load('textures/monster_bat_001A.png');
        batTexture.flipY = false;
        
        this.loader.load('bat.glb', (gltf) => {
            this.bat = gltf.scene;
            this.bat.scale.set(0.35, 0.35, 0.35);
            
            // Сидит на пеньке у костра
            this.bat.position.set(3.5, 0.5, 3.5);
            this.bat.rotation.y = -Math.PI / 4; // Смотрит на костёр
            
            // Текстура
            this.bat.traverse((child) => {
                if (child.isMesh) {
                    child.material = new THREE.MeshStandardMaterial({
                        map: batTexture,
                        side: THREE.DoubleSide
                    });
                }
            });
            
            this.scene.add(this.bat);
            
            // Анимация (медленное дыхание)
            if (gltf.animations && gltf.animations.length > 0) {
                this.batMixer = new THREE.AnimationMixer(this.bat);
                const idleClip = gltf.animations.find(c => c.name.includes('idle_bat'));
                if (idleClip) {
                    const action = this.batMixer.clipAction(idleClip);
                    action.timeScale = 0.5; // Медленно, грустно
                    action.play();
                }
            }
            
            // Система дружбы
            this.batFriendship = 0; // 0-100
            this.batIsCompanion = false;
            this.batMet = false;
            
            console.log('🦇 Мышь сидит у костра, ждёт друга...');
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
        const time = Date.now() * 0.001;
        
        if (this.mixer) this.mixer.update(delta);
        if (this.batMixer) this.batMixer.update(delta);
        
        this.updateMovement(delta);
        this.updateBat(delta);
        this.updateAtmosphere(time, delta);
        this.updateCamera();
        this.renderer.render(this.scene, this.camera);
    }
    
    updateAtmosphere(time, delta) {
        // Мерцание костра
        if (this.fireLight) {
            this.fireLight.intensity = 2 + Math.sin(time * 8) * 0.5 + Math.sin(time * 12) * 0.3;
            this.fireLight2.intensity = 1 + Math.sin(time * 10 + 1) * 0.4;
        }
        
        // Частицы огня
        if (this.fireParticles) {
            this.fireParticles.forEach(p => {
                p.life += delta * p.velocity;
                p.mesh.position.y = (p.life % 1) * 1.5;
                p.mesh.position.x = Math.sin(time * 3 + p.life * 5) * 0.2;
                p.mesh.position.z = Math.cos(time * 2 + p.life * 4) * 0.2;
                p.mesh.material.opacity = 1 - (p.life % 1);
                
                const scale = 0.05 + (1 - (p.life % 1)) * 0.1;
                p.mesh.scale.set(scale, scale, scale);
            });
        }
        
        // Светлячки
        if (this.fireflies) {
            this.fireflies.forEach(f => {
                f.glowPhase += delta * f.speed;
                
                // Мерцание
                const glow = Math.sin(f.glowPhase) * 0.5 + 0.5;
                f.mesh.material.opacity = glow * 0.8;
                f.light.intensity = glow * 0.3;
                
                // Плавное движение
                f.mesh.position.x += Math.sin(time * f.speed + f.phase) * 0.01;
                f.mesh.position.z += Math.cos(time * f.speed * 0.7 + f.phase) * 0.01;
                f.mesh.position.y = f.baseY + Math.sin(time * 0.5 + f.phase) * 0.3;
            });
        }
        
        // Мягкое мерцание звёзд
        if (this.stars) {
            this.stars.material.opacity = 0.6 + Math.sin(time * 0.5) * 0.2;
        }
    }
    
    updateBat(delta) {
        if (!this.bat || !this.dog) return;
        
        const time = Date.now() * 0.001;
        
        // Если мышь ещё не компаньон — проверяем расстояние для встречи
        if (!this.batIsCompanion) {
            const dist = this.dog.position.distanceTo(this.bat.position);
            
            // Мышь смотрит на собаку когда та близко
            if (dist < 8) {
                const lookAngle = Math.atan2(
                    this.dog.position.x - this.bat.position.x,
                    this.dog.position.z - this.bat.position.z
                );
                this.bat.rotation.y += (lookAngle - this.bat.rotation.y) * 0.05;
            }
            
            // Начало диалога при приближении
            if (dist < 3 && !this.batMet) {
                this.batMet = true;
                this.showBatDialogue();
            }
            
            // Грустное покачивание на месте
            this.bat.position.y = 0.5 + Math.sin(time * 2) * 0.03;
            
        } else {
            // Компаньон летит за собакой
            const offsetX = -0.6;
            const offsetZ = -0.8;
            const height = 0.7;
            
            const angle = this.dog.rotation.y;
            const worldOffsetX = Math.cos(angle) * offsetX - Math.sin(angle) * offsetZ;
            const worldOffsetZ = Math.sin(angle) * offsetX + Math.cos(angle) * offsetZ;
            
            this.batAngle += delta * 3;
            const bob = Math.sin(this.batAngle) * 0.1;
            const sway = Math.sin(this.batAngle * 0.7) * 0.05;
            
            const targetX = this.dog.position.x + worldOffsetX + sway;
            const targetY = this.dog.position.y + height + bob;
            const targetZ = this.dog.position.z + worldOffsetZ;
            
            this.bat.position.x += (targetX - this.bat.position.x) * 0.08;
            this.bat.position.y += (targetY - this.bat.position.y) * 0.12;
            this.bat.position.z += (targetZ - this.bat.position.z) * 0.08;
            
            const targetRotY = this.dog.rotation.y + 0.3;
            this.bat.rotation.y += (targetRotY - this.bat.rotation.y) * 0.1;
        }
    }
    
    showBatDialogue() {
        // Создаём UI диалога
        const dialogBox = document.createElement('div');
        dialogBox.id = 'dialogue-box';
        dialogBox.innerHTML = `
            <div class="dialogue-content">
                <div class="speaker">🦇 ???</div>
                <div class="text" id="dialogue-text"></div>
                <div class="choices" id="dialogue-choices"></div>
            </div>
        `;
        dialogBox.style.cssText = `
            position: fixed;
            bottom: 50px;
            left: 50%;
            transform: translateX(-50%);
            background: linear-gradient(180deg, rgba(20,20,40,0.95) 0%, rgba(10,10,30,0.98) 100%);
            border: 2px solid rgba(255,150,50,0.5);
            border-radius: 15px;
            padding: 20px 30px;
            color: #fff;
            font-family: 'Georgia', serif;
            max-width: 600px;
            z-index: 1000;
            box-shadow: 0 0 30px rgba(255,100,0,0.3);
        `;
        document.body.appendChild(dialogBox);
        
        // Диалоги
        const dialogues = [
            {
                speaker: '🦇 ???',
                text: '*вздрагивает* ...Кто здесь? *прижимает крылья*',
                choices: [
                    { text: '*осторожно подойти и сесть рядом*', next: 1, friendship: 15 },
                    { text: '*тихо гавкнуть в знак приветствия*', next: 2, friendship: 10 }
                ]
            },
            {
                speaker: '🦇 Летучая мышь',
                text: '...Ты не собираешься меня прогнать? Все обычно боятся... или злятся.',
                choices: [
                    { text: '*лечь рядом, показывая что не опасен*', next: 3, friendship: 20 },
                    { text: '*наклонить голову, слушая*', next: 3, friendship: 15 }
                ]
            },
            {
                speaker: '🦇 Летучая мышь',
                text: '*удивлённо* Ты... тоже один? Я вижу это в твоих глазах...',
                choices: [
                    { text: '*грустно кивнуть*', next: 3, friendship: 15 },
                    { text: '*посмотреть на звёзды*', next: 3, friendship: 10 }
                ]
            },
            {
                speaker: '🦇 Летучая мышь',
                text: 'Меня зовут... впрочем, это неважно. Давно никто не спрашивал. *пауза* А ты... ты ищешь дорогу домой, да?',
                choices: [
                    { text: '*решительно кивнуть*', next: 4, friendship: 10 },
                    { text: '*неуверенно посмотреть вдаль*', next: 4, friendship: 5 }
                ]
            },
            {
                speaker: '🦇 Мила',
                text: 'Мила. Меня зовут Мила. *расправляет крылья* Может... мы могли бы искать вместе? Я знаю этот лес. А одной так... холодно.',
                choices: [
                    { text: '*радостно вильнуть хвостом* Конечно!', next: 'end', friendship: 25, companion: true },
                    { text: '*задуматься* Мне нужно идти одному...', next: 'end', friendship: 0, companion: false }
                ]
            }
        ];
        
        let currentDialogue = 0;
        
        const showDialogue = (index) => {
            const d = dialogues[index];
            document.querySelector('.speaker').textContent = d.speaker;
            
            // Эффект печатающегося текста
            const textEl = document.getElementById('dialogue-text');
            textEl.textContent = '';
            let charIndex = 0;
            const typeInterval = setInterval(() => {
                if (charIndex < d.text.length) {
                    textEl.textContent += d.text[charIndex];
                    charIndex++;
                } else {
                    clearInterval(typeInterval);
                    showChoices(d.choices);
                }
            }, 30);
        };
        
        const showChoices = (choices) => {
            const choicesEl = document.getElementById('dialogue-choices');
            choicesEl.innerHTML = '';
            
            choices.forEach((choice, i) => {
                const btn = document.createElement('button');
                btn.textContent = choice.text;
                btn.style.cssText = `
                    display: block;
                    width: 100%;
                    margin: 8px 0;
                    padding: 12px 20px;
                    background: rgba(255,150,50,0.2);
                    border: 1px solid rgba(255,150,50,0.5);
                    border-radius: 8px;
                    color: #fff;
                    font-size: 14px;
                    cursor: pointer;
                    text-align: left;
                    transition: all 0.2s;
                `;
                btn.onmouseover = () => btn.style.background = 'rgba(255,150,50,0.4)';
                btn.onmouseout = () => btn.style.background = 'rgba(255,150,50,0.2)';
                
                btn.onclick = () => {
                    this.batFriendship += choice.friendship || 0;
                    
                    if (choice.next === 'end') {
                        dialogBox.remove();
                        if (choice.companion) {
                            this.batIsCompanion = true;
                            this.showNotification('🦇 Мила присоединилась к вам!');
                            console.log('💕 Дружба: ' + this.batFriendship);
                        } else {
                            this.showNotification('Мила остаётся у костра...');
                        }
                    } else {
                        showDialogue(choice.next);
                    }
                };
                
                choicesEl.appendChild(btn);
            });
        };
        
        showDialogue(0);
    }
    
    showNotification(text) {
        const notif = document.createElement('div');
        notif.textContent = text;
        notif.style.cssText = `
            position: fixed;
            top: 100px;
            left: 50%;
            transform: translateX(-50%);
            background: rgba(0,0,0,0.8);
            color: #ffcc66;
            padding: 15px 30px;
            border-radius: 10px;
            font-size: 18px;
            z-index: 1000;
            animation: fadeInOut 3s forwards;
        `;
        document.body.appendChild(notif);
        
        setTimeout(() => notif.remove(), 3000);
    }
}

// CSS для анимации
const style = document.createElement('style');
style.textContent = `
    @keyframes fadeInOut {
        0% { opacity: 0; transform: translateX(-50%) translateY(-20px); }
        15% { opacity: 1; transform: translateX(-50%) translateY(0); }
        85% { opacity: 1; transform: translateX(-50%) translateY(0); }
        100% { opacity: 0; transform: translateX(-50%) translateY(-20px); }
    }
`;
document.head.appendChild(style);

window.addEventListener('DOMContentLoaded', () => new BadrikGame());
