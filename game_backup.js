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
        
        // Режим игры: 'hub', 'toTheMoon', 'boneWars', 'dogRace'
        this.gameMode = 'hub';
        this.portals = [];
        
        // Прыжок с зарядкой (для режимов)
        this.isJumping = false;
        this.isGrounded = true;
        this.velocityY = 0;
        this.velocityX = 0;
        this.velocityZ = 0;
        this.gravity = -25;
        this.jumpForceMin = 5;
        this.jumpForceMax = 14;
        this.jumpCharging = false;
        this.jumpCharge = 0;
        this.jumpChargeSpeed = 2.5; // Скорость заряда
        
        // Ragdoll / падение
        this.isRagdoll = false;
        this.ragdollTime = 0;
        this.ragdollRotationX = 0;
        this.ragdollRotationZ = 0;
        this.ragdollSpinX = 0;  // Скорость вращения
        this.ragdollSpinZ = 0;
        this.ragdollBounces = 0;
        this.maxHeight = 0;
        this.lastGroundY = 0;  // Для расчёта высоты падения
        
        // Платформы
        this.platforms = [];
        this.currentPlatform = null;
        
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
        try {
            console.log('🐕 Badrik: Инициализация...');
            
            // Предзагрузка текстур
            for (const [key, path] of Object.entries(this.textureMap)) {
                const tex = this.textureLoader.load(path);
                tex.flipY = false;
                tex.colorSpace = THREE.SRGBColorSpace;
                this.textures[key] = tex;
            }
            console.log('✅ Текстуры загружены');
            
            this.initMenuScene();
            console.log('✅ Меню создано');
            
            this.initMenuUI();
            console.log('✅ UI инициализирован');
            
            this.animateMenu();
            console.log('✅ Анимация меню запущена');
        } catch (e) {
            console.error('❌ Ошибка инициализации:', e);
        }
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
            // Скрываем мех и контроллеры
            if (child.name && (child.name.includes('fur') || child.name.includes('CTRL'))) {
                child.visible = false;
                return;
            }
            
            if (child.isMesh) {
                child.castShadow = true;
                child.receiveShadow = true;
                child.visible = true;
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
        try {
            console.log('🎮 Запуск игры...');
            this.isInMenu = false;
            document.getElementById('menu').style.display = 'none';
            document.getElementById('gameContainer').style.display = 'block';
            
            this.initThreeJS();
            console.log('✅ Three.js инициализирован');
            this.setupLights();
            console.log('✅ Свет настроен');
            this.createWorld();
            console.log('✅ Мир создан');
            this.loadDog();
            console.log('✅ Собака загружается...');
            this.setupInput();
            console.log('✅ Управление настроено');
            this.animate();
            console.log('✅ Анимация запущена');
        } catch (e) {
            console.error('❌ Ошибка запуска:', e);
        }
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
        // Удаляем старое освещение
        this.scene.children.filter(c => c.isLight).forEach(l => this.scene.remove(l));
        
        if (this.gameMode === 'toTheMoon') {
            // Тёмная космическая атмосфера
            const moonLight = new THREE.DirectionalLight(0x8888ff, 0.8);
            moonLight.position.set(0, 100, 30);
            moonLight.castShadow = true;
            moonLight.shadow.camera.left = -30;
            moonLight.shadow.camera.right = 30;
            moonLight.shadow.camera.top = 120;
            moonLight.shadow.camera.bottom = -10;
            moonLight.shadow.mapSize.width = 2048;
            moonLight.shadow.mapSize.height = 2048;
            this.scene.add(moonLight);
            
            this.scene.add(new THREE.AmbientLight(0x222244, 0.3));
            this.scene.add(new THREE.HemisphereLight(0x111133, 0x000011, 0.2));
        } else {
            // Солнечный хаб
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
    }
    
    createWorld() {
        if (this.gameMode === 'hub') {
            this.createHub();
        } else if (this.gameMode === 'toTheMoon') {
            this.createToTheMoonLevel();
        }
    }
    
    // ==================== ХАБ ====================
    
    createHub() {
        this.scene.background = new THREE.Color(0x87ceeb);
        this.scene.fog = new THREE.Fog(0x87ceeb, 30, 80);
        
        // Земля - уютная поляна
        const groundGeo = new THREE.CircleGeometry(25, 32);
        const groundMat = new THREE.MeshStandardMaterial({ color: 0x4a7c32, roughness: 0.9 });
        const ground = new THREE.Mesh(groundGeo, groundMat);
        ground.rotation.x = -Math.PI / 2;
        ground.receiveShadow = true;
        this.scene.add(ground);
        
        // Добавляем землю как платформу для коллизий
        this.platforms.push({
            position: { x: 0, y: 0, z: 0 },
            userData: { type: 'ground', width: 50, height: 0.1, depth: 50 }
        });
        
        // Создаём порталы (будки)
        this.createPortal(-8, 0, -5, 'toTheMoon', '🚀 To The Moon', 0x4444aa);
        this.createPortal(8, 0, -5, 'boneWars', '⚔️ Bone Wars', 0xaa4444);
        this.createPortal(0, 0, -10, 'dogRace', '🏁 Dog Race', 0x44aa44);
        
        // Декорации
        this.createHubDecorations();
        
        console.log('🏠 Хаб создан!');
    }
    
    createPortal(x, y, z, mode, label, color) {
        const portal = new THREE.Group();
        portal.position.set(x, y, z);
        
        // Будка
        const houseGeo = new THREE.BoxGeometry(2, 2, 2);
        const houseMat = new THREE.MeshStandardMaterial({ color: 0x8B4513, roughness: 0.8 });
        const house = new THREE.Mesh(houseGeo, houseMat);
        house.position.y = 1;
        house.castShadow = true;
        portal.add(house);
        
        // Крыша
        const roofGeo = new THREE.ConeGeometry(1.8, 1, 4);
        const roofMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.position.y = 2.5;
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = true;
        portal.add(roof);
        
        // Вход (светящийся)
        const doorGeo = new THREE.PlaneGeometry(1, 1.5);
        const doorMat = new THREE.MeshStandardMaterial({ 
            color: color, 
            emissive: color,
            emissiveIntensity: 0.5
        });
        const door = new THREE.Mesh(doorGeo, doorMat);
        door.position.set(0, 0.8, 1.01);
        portal.add(door);
        
        // Иконка сверху (в зависимости от режима)
        if (mode === 'toTheMoon') {
            const rocketGeo = new THREE.ConeGeometry(0.3, 1, 8);
            const rocketMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x4444ff, emissiveIntensity: 0.3 });
            const rocket = new THREE.Mesh(rocketGeo, rocketMat);
            rocket.position.y = 3.5;
            portal.add(rocket);
        }
        
        // Свет от портала
        const light = new THREE.PointLight(color, 1, 5);
        light.position.set(0, 1, 1.5);
        portal.add(light);
        
        this.scene.add(portal);
        
        // Сохраняем данные портала
        this.portals.push({
            mesh: portal,
            position: new THREE.Vector3(x, y, z),
            mode: mode,
            label: label,
            radius: 2
        });
    }
    
    createHubDecorations() {
        // Деревья
        for (let i = 0; i < 8; i++) {
            const angle = (i / 8) * Math.PI * 2;
            const dist = 18 + Math.random() * 5;
            this.createTree(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
        }
        
        // Миска с водой (зеркало для примерки скинов)
        const bowlGeo = new THREE.CylinderGeometry(1.5, 1.2, 0.3, 16);
        const bowlMat = new THREE.MeshStandardMaterial({ color: 0x666666, metalness: 0.8 });
        const bowl = new THREE.Mesh(bowlGeo, bowlMat);
        bowl.position.set(5, 0.15, 5);
        this.scene.add(bowl);
        
        // Вода в миске
        const waterGeo = new THREE.CircleGeometry(1.3, 16);
        const waterMat = new THREE.MeshStandardMaterial({ 
            color: 0x4488ff, 
            metalness: 0.9, 
            roughness: 0.1,
            transparent: true,
            opacity: 0.8
        });
        const water = new THREE.Mesh(waterGeo, waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.set(5, 0.31, 5);
        this.scene.add(water);
        
        // Мячик
        const ballGeo = new THREE.SphereGeometry(0.3, 16, 16);
        const ballMat = new THREE.MeshStandardMaterial({ color: 0xff4444 });
        const ball = new THREE.Mesh(ballGeo, ballMat);
        ball.position.set(-4, 0.3, 4);
        ball.castShadow = true;
        this.scene.add(ball);
    }
    
    createTree(x, y, z) {
        const tree = new THREE.Group();
        
        // Ствол
        const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 2, 8);
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3520 });
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1;
        trunk.castShadow = true;
        tree.add(trunk);
        
        // Крона
        const leavesGeo = new THREE.SphereGeometry(1.5, 8, 6);
        const leavesMat = new THREE.MeshStandardMaterial({ color: 0x228833 });
        const leaves = new THREE.Mesh(leavesGeo, leavesMat);
        leaves.position.y = 2.8;
        leaves.castShadow = true;
        tree.add(leaves);
        
        tree.position.set(x, y, z);
        this.scene.add(tree);
    }
    
    // ==================== TO THE MOON ====================
    
    createToTheMoonLevel() {
        this.scene.background = new THREE.Color(0x0a0a1a);
        this.scene.fog = new THREE.Fog(0x0a0a1a, 30, 150);
        
        // Стартовая платформа (гарантированно работает)
        const startGeo = new THREE.CylinderGeometry(5, 5, 1, 32);
        const startMat = new THREE.MeshStandardMaterial({ color: 0x555555 });
        const startPlatform = new THREE.Mesh(startGeo, startMat);
        startPlatform.position.set(0, -0.5, 0);
        startPlatform.receiveShadow = true;
        this.scene.add(startPlatform);
        
        // Добавляем в коллизии
        this.platforms.push({
            position: new THREE.Vector3(0, 0, 0),
            userData: { type: 'start', width: 10, height: 1, depth: 10 }
        });
        
        // Загружаем 3D уровень из Blender
        this.loadLevelModel();
        
        // Портал назад в хаб
        this.createReturnPortal(0, 0.5, -4);
    }
    
    loadLevelModel() {
        this.loader.load('level_to_the_moon.glb', (gltf) => {
            const level = gltf.scene;
            
            level.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                    
                    const name = child.name.toLowerCase();
                    
                    // Сетка края мира — красим в зелёный и пропускаем коллизии
                    if (name.includes('grid') || name.includes('тор') || name.includes('цилиндр')) {
                        if (name.includes('grid') || name.includes('тор') || 
                            (name.includes('цилиндр') && child.scale.y > 50)) {
                            child.material = new THREE.MeshBasicMaterial({
                                color: 0x00ff44,
                                transparent: true,
                                opacity: 0.3
                            });
                        }
                        return; // Не добавляем в коллизии
                    }
                    
                    // Пропускаем декор
                    if (name.includes('star') || name.includes('cloud_decor') ||
                        name.includes('floating') || name.includes('сфера')) {
                        return;
                    }
                    
                    // Определяем тип
                    let type = 'normal';
                    if (name.includes('green')) {
                        type = 'green_candle';
                    } else if (name.includes('moon') || name.includes('finish')) {
                        type = 'finish';
                    }
                    
                    // Размеры
                    child.geometry.computeBoundingBox();
                    const bbox = child.geometry.boundingBox;
                    const size = new THREE.Vector3();
                    bbox.getSize(size);
                    size.multiply(child.scale);
                    
                    // Позиция
                    const worldPos = new THREE.Vector3();
                    child.getWorldPosition(worldPos);
                    
                    // Добавляем платформу
                    this.platforms.push({
                        mesh: child,
                        position: worldPos,
                        userData: {
                            type: type,
                            width: Math.abs(size.x) || 2,
                            height: Math.abs(size.y) || 0.5,
                            depth: Math.abs(size.z) || 2
                        }
                    });
                }
            });
            
            this.scene.add(level);
            console.log(`🌙 Уровень загружен! ${this.platforms.length} платформ`);
            
            // Отладка: покажем первые платформы
            this.platforms.slice(0, 5).forEach((p, i) => {
                console.log(`Платформа ${i}: pos=(${p.position.x.toFixed(1)}, ${p.position.y.toFixed(1)}, ${p.position.z.toFixed(1)}), size=(${p.userData.width.toFixed(1)}, ${p.userData.height.toFixed(1)}, ${p.userData.depth.toFixed(1)})`);
            });
        });
    }
    
    createReturnPortal(x, y, z) {
        const portalGeo = new THREE.TorusGeometry(0.8, 0.15, 8, 16);
        const portalMat = new THREE.MeshStandardMaterial({ 
            color: 0x00ff00, 
            emissive: 0x00ff00,
            emissiveIntensity: 0.5
        });
        const portal = new THREE.Mesh(portalGeo, portalMat);
        portal.position.set(x, y + 1, z);
        portal.rotation.x = Math.PI / 2;
        this.scene.add(portal);
        
        this.portals.push({
            mesh: portal,
            position: new THREE.Vector3(x, y, z),
            mode: 'hub',
            label: '🏠 Домой',
            radius: 1.5
        });
    }
    
    createPlatform(x, y, z, width, height, depth, color, type = 'normal') {
        const geo = new THREE.BoxGeometry(width, height, depth);
        const mat = new THREE.MeshStandardMaterial({ 
            color: color,
            roughness: 0.8,
            metalness: 0.2
        });
        const platform = new THREE.Mesh(geo, mat);
        platform.position.set(x, y, z);
        platform.castShadow = true;
        platform.receiveShadow = true;
        
        platform.userData = {
            type: type,
            width: width,
            height: height,
            depth: depth
        };
        
        this.scene.add(platform);
        this.platforms.push(platform);
        
        return platform;
    }
    
    loadDog() {
        this.loader.load('bulldog.glb', (gltf) => {
            this.dog = gltf.scene;
            this.dog.scale.set(1, 1, 1);
            this.dog.position.set(0, 0, 0);
            
            this.applyTextureToModel(this.dog, this.selectedSkin);
            this.scene.add(this.dog);
            this.setupAnimations(gltf);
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
            
            // Действия в хабе
            if (this.gameMode === 'hub') {
                if (e.key === '1') this.toggleSit();
                if (e.key === '2') this.toggleLay();
                if (e.key === '3') this.doScratch();
                // Простой прыжок в хабе
                if (e.key === ' ' && this.isGrounded) {
                    this.velocityY = 6;
                    this.isGrounded = false;
                }
            }
            
            // Простой прыжок в режимах - сразу при нажатии
            if (this.gameMode !== 'hub' && e.key === ' ' && this.isGrounded && !this.isRagdoll) {
                this.executeJump();
            }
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
    
    executeJump() {
        if (!this.isGrounded || this.isRagdoll) return;
        
        // Простой прыжок - только вверх, как в хабе
        this.velocityY = 8;
        this.isGrounded = false;
        this.isJumping = true;
    }

    
    // === ФИЗИКА И ДВИЖЕНИЕ ===
    
    updateMovement(delta) {
        if (!this.dog) return;
        
        // Если в ragdoll - отдельная физика
        if (this.isRagdoll) {
            this.updateRagdoll(delta);
            return;
        }
        
        // Проверяем порталы
        this.checkPortals();
        
        // В хабе - обычная гравитация, в режимах - прыжковая механика
        if (this.gameMode === 'hub') {
            this.updateHubMovement(delta);
        } else {
            this.updateGameModeMovement(delta);
        }
    }
    
    updateHubMovement(delta) {
        // Простая гравитация
        if (!this.isGrounded) {
            this.velocityY += this.gravity * delta;
            this.dog.position.y += this.velocityY * delta;
            
            if (this.dog.position.y <= 0) {
                this.dog.position.y = 0;
                this.velocityY = 0;
                this.isGrounded = true;
            }
        }
        
        // Простой прыжок в хабе
        if (this.keys[' '] && this.isGrounded && this.state !== 'sitting' && this.state !== 'laying') {
            this.velocityY = 6;
            this.isGrounded = false;
        }
        
        // Движение (если не сидим/лежим)
        if (this.state !== 'sitting' && this.state !== 'laying') {
            let moveForward = 0, moveRight = 0;
            
            if (this.keys['w']) moveForward = 1;
            if (this.keys['s']) moveForward = -1;
            if (this.keys['a']) moveRight = 1;
            if (this.keys['d']) moveRight = -1;
            
            if (this.joystickData.active) {
                moveForward = this.joystickData.y;
                moveRight = -this.joystickData.x;
            }
            
            const isMoving = Math.abs(moveForward) > 0.1 || Math.abs(moveRight) > 0.1;
            
            if (isMoving) {
                const camDir = this.cameraAngleX + Math.PI;
                const worldX = Math.sin(camDir) * moveForward + Math.sin(camDir + Math.PI/2) * moveRight;
                const worldZ = Math.cos(camDir) * moveForward + Math.cos(camDir + Math.PI/2) * moveRight;
                
                const speed = this.keys['shift'] ? this.walkSpeed : this.runSpeed;
                this.dog.position.x += worldX * speed * delta;
                this.dog.position.z += worldZ * speed * delta;
                
                // Ограничение в пределах хаба
                const maxDist = 23;
                const dist = Math.sqrt(this.dog.position.x ** 2 + this.dog.position.z ** 2);
                if (dist > maxDist) {
                    this.dog.position.x *= maxDist / dist;
                    this.dog.position.z *= maxDist / dist;
                }
                
                // Поворот
                const targetAngle = Math.atan2(worldX, worldZ);
                let angleDiff = targetAngle - this.dog.rotation.y;
                while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
                while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
                this.dog.rotation.y += angleDiff * 0.15;
                
                // Анимация
                if (this.state !== 'running' && !this.keys['shift']) {
                    this.state = 'running';
                    this.playAnimation('run_A_0');
                } else if (this.state !== 'walking' && this.keys['shift']) {
                    this.state = 'walking';
                    this.playAnimation('walk_A_0');
                }
            } else {
                if (this.state === 'running' || this.state === 'walking') {
                    this.state = 'idle';
                    this.playAnimation('idle_A_0');
                }
            }
        }
    }
    
    updateGameModeMovement(delta) {
        // Гравитация
        if (!this.isGrounded) {
            this.velocityY += this.gravity * delta;
            this.dog.position.y += this.velocityY * delta;
        }
        
        // Проверка коллизий с платформами
        this.checkPlatformCollisions();
        
        // Проверка падения
        if (this.dog.position.y < -10) {
            this.onFall();
        }
        
        // Обновляем максимальную высоту
        if (this.dog.position.y > this.maxHeight) {
            this.maxHeight = this.dog.position.y;
        }
        
        // Движение - ТОЛЬКО на земле
        if (!this.isGrounded) return;
        
        let moveForward = 0, moveRight = 0;
        
        if (this.keys['w']) moveForward = 1;
        if (this.keys['s']) moveForward = -1;
        if (this.keys['a']) moveRight = 1;
        if (this.keys['d']) moveRight = -1;
        
        if (this.joystickData.active) {
            moveForward = this.joystickData.y;
            moveRight = -this.joystickData.x;
        }
        
        const isMoving = Math.abs(moveForward) > 0.1 || Math.abs(moveRight) > 0.1;
        
        if (isMoving) {
            const camDir = this.cameraAngleX + Math.PI;
            const worldX = Math.sin(camDir) * moveForward + Math.sin(camDir + Math.PI/2) * moveRight;
            const worldZ = Math.cos(camDir) * moveForward + Math.cos(camDir + Math.PI/2) * moveRight;
            
            // Одинаковая скорость на земле и в воздухе
            const speed = this.runSpeed;
            this.dog.position.x += worldX * speed * delta;
            this.dog.position.z += worldZ * speed * delta;
            
            // Поворот
            const targetAngle = Math.atan2(worldX, worldZ);
            let angleDiff = targetAngle - this.dog.rotation.y;
            while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
            while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
            this.dog.rotation.y += angleDiff * 0.15;
            
            // Анимация
            if (this.isGrounded && this.state !== 'running') {
                this.state = 'running';
                this.playAnimation('run_A_0');
            }
        } else {
            if (this.isGrounded && (this.state === 'running' || this.state === 'walking')) {
                this.state = 'idle';
                this.playAnimation('idle_A_0');
            }
        }
    }
    
    checkPlatformCollisions() {
        const dogPos = this.dog.position;
        const dogRadius = 0.3;
        let onPlatform = false;
        
        for (const platform of this.platforms) {
            const p = platform.position;
            const d = platform.userData;
            
            if (!d) continue;
            
            // Границы платформы
            const halfW = d.width / 2;
            const halfD = d.depth / 2;
            const topY = p.y + d.height / 2;
            
            // Проверяем над платформой ли мы
            const onTopX = dogPos.x > p.x - halfW && dogPos.x < p.x + halfW;
            const onTopZ = dogPos.z > p.z - halfD && dogPos.z < p.z + halfD;
            
            // Приземление
            if (onTopX && onTopZ && this.velocityY <= 0) {
                if (dogPos.y <= topY + 0.5 && dogPos.y >= topY - 0.3) {
                    dogPos.y = topY;
                    this.velocityY = 0;
                    this.isGrounded = true;
                    this.isJumping = false;
                    onPlatform = true;
                    
                    // Батут
                    if (d.type === 'green_candle') {
                        this.velocityY = 12;
                        this.isGrounded = false;
                    } else if (d.type === 'finish') {
                        this.onWin();
                    }
                }
            }
        }
        
        if (!onPlatform && this.velocityY < 0) {
            this.isGrounded = false;
        }
    }
    }
    
    onFall() {
        // Вместо мгновенного респавна - включаем ragdoll!
        if (!this.isRagdoll && this.gameMode !== 'hub') {
            this.startRagdoll('fall');
        } else {
            // В хабе просто респавн
            this.respawn();
        }
    }
    
    startRagdoll(reason = 'fall') {
        if (this.isRagdoll) return;
        
        console.log(`🎭 RAGDOLL! Причина: ${reason}`);
        
        this.isRagdoll = true;
        this.ragdollTime = 0;
        this.ragdollBounces = 0;
        
        // Случайное вращение в зависимости от причины
        if (reason === 'fall') {
            this.ragdollSpinX = (Math.random() - 0.5) * 15;
            this.ragdollSpinZ = (Math.random() - 0.5) * 10;
        } else if (reason === 'impact') {
            // Сильный удар - больше вращения
            this.ragdollSpinX = (Math.random() - 0.5) * 25;
            this.ragdollSpinZ = (Math.random() - 0.5) * 20;
            // Добавляем импульс от удара
            this.velocityY = 5 + Math.random() * 5;
        }
        
        // Останавливаем текущую анимацию
        if (this.currentAction) {
            this.currentAction.fadeOut(0.1);
        }
    }
    
    updateRagdoll(delta) {
        if (!this.isRagdoll || !this.dog) return;
        
        this.ragdollTime += delta;
        
        // Гравитация
        this.velocityY += this.gravity * delta;
        
        // Применяем скорости
        this.dog.position.x += this.velocityX * delta;
        this.dog.position.y += this.velocityY * delta;
        this.dog.position.z += this.velocityZ * delta;
        
        // Вращение (кувыркание)
        this.ragdollRotationX += this.ragdollSpinX * delta;
        this.ragdollRotationZ += this.ragdollSpinZ * delta;
        
        this.dog.rotation.x = this.ragdollRotationX;
        this.dog.rotation.z = this.ragdollRotationZ;
        
        // Замедление вращения от "сопротивления воздуха"
        this.ragdollSpinX *= 0.995;
        this.ragdollSpinZ *= 0.995;
        
        // Трение в воздухе
        this.velocityX *= 0.99;
        this.velocityZ *= 0.99;
        
        // Проверка столкновений с платформами (отскоки)
        this.checkRagdollCollisions();
        
        // Падение за пределы - респавн
        if (this.dog.position.y < -20) {
            this.endRagdoll();
            this.respawn();
        }
        
        // Максимальное время ragdoll
        if (this.ragdollTime > 5) {
            this.endRagdoll();
            this.respawn();
        }
    }
    
    checkRagdollCollisions() {
        const dogPos = this.dog.position;
        
        for (const platform of this.platforms) {
            const p = platform.position;
            const d = platform.userData;
            
            if (!d) continue;
            
            const minX = p.x - d.width / 2 - 0.3;
            const maxX = p.x + d.width / 2 + 0.3;
            const minZ = p.z - d.depth / 2 - 0.3;
            const maxZ = p.z + d.depth / 2 + 0.3;
            const topY = p.y + d.height / 2;
            const bottomY = p.y - d.height / 2;
            
            // Проверка попадания в зону платформы
            if (dogPos.x > minX && dogPos.x < maxX &&
                dogPos.z > minZ && dogPos.z < maxZ) {
                
                // Удар сверху
                if (this.velocityY < 0 && dogPos.y <= topY + 0.5 && dogPos.y >= topY - 0.3) {
                    this.ragdollBounce(topY, 'top');
                    return;
                }
                
                // Удар снизу
                if (this.velocityY > 0 && dogPos.y >= bottomY - 0.5 && dogPos.y <= bottomY + 0.3) {
                    this.ragdollBounce(bottomY, 'bottom');
                    return;
                }
            }
            
            // Боковые удары
            if (dogPos.y > bottomY && dogPos.y < topY + 0.5) {
                if (dogPos.z > minZ && dogPos.z < maxZ) {
                    if (Math.abs(dogPos.x - minX) < 0.5 && this.velocityX > 0) {
                        this.ragdollBounce(0, 'side');
                        this.velocityX = -this.velocityX * 0.5;
                    }
                    if (Math.abs(dogPos.x - maxX) < 0.5 && this.velocityX < 0) {
                        this.ragdollBounce(0, 'side');
                        this.velocityX = -this.velocityX * 0.5;
                    }
                }
            }
        }
    }
    
    ragdollBounce(surfaceY, direction) {
        this.ragdollBounces++;
        
        console.log(`💥 BONK! (${this.ragdollBounces})`);
        
        if (direction === 'top') {
            // Отскок от поверхности
            const bounceForce = Math.min(Math.abs(this.velocityY) * 0.4, 8);
            this.velocityY = bounceForce;
            this.dog.position.y = surfaceY + 0.1;
            
            // Добавляем вращение от удара
            this.ragdollSpinX += (Math.random() - 0.5) * 10;
            this.ragdollSpinZ += (Math.random() - 0.5) * 8;
            
            // После нескольких отскоков - остановка
            if (this.ragdollBounces >= 3 && bounceForce < 2) {
                this.endRagdoll();
                this.dog.position.y = surfaceY;
                this.isGrounded = true;
            }
        } else if (direction === 'bottom') {
            this.velocityY = -this.velocityY * 0.3;
            this.ragdollSpinX += (Math.random() - 0.5) * 5;
        } else if (direction === 'side') {
            this.ragdollSpinZ += (Math.random() - 0.5) * 8;
        }
    }
    
    endRagdoll() {
        if (!this.isRagdoll) return;
        
        console.log(`🐕 Ragdoll окончен, отскоков: ${this.ragdollBounces}`);
        
        this.isRagdoll = false;
        this.ragdollTime = 0;
        this.ragdollBounces = 0;
        
        // Плавно возвращаем ротацию к нормальной
        this.ragdollRotationX = 0;
        this.ragdollRotationZ = 0;
        this.dog.rotation.x = 0;
        this.dog.rotation.z = 0;
        
        // Сбрасываем скорости
        this.velocityX = 0;
        this.velocityZ = 0;
        
        // Возвращаем анимацию
        this.state = 'idle';
        this.playAnimation('idle_A_0');
    }
    
    respawn() {
        console.log(`💀 Респавн! Макс высота: ${this.maxHeight.toFixed(1)}м`);
        
        this.endRagdoll();
        
        this.dog.position.set(0, 1, 0);
        this.dog.rotation.set(0, 0, 0);
        this.velocityX = 0;
        this.velocityY = 0;
        this.velocityZ = 0;
        this.isGrounded = false;
        this.isJumping = false;
        this.maxHeight = 0;
        this.lastGroundY = 0;
    }
    
    onWin() {
        console.log(`🌙 ПОБЕДА! Добрался до Луны!`);
        alert('🌙 Ты добрался до ЛУНЫ! Возвращаемся в хаб...');
        this.switchGameMode('hub');
    }
    
    checkPortals() {
        if (!this.dog) return;
        
        for (const portal of this.portals) {
            const dist = this.dog.position.distanceTo(portal.position);
            
            if (dist < portal.radius) {
                // Показываем подсказку
                this.showPortalHint(portal.label);
                
                // Вход по E или автоматически
                if (this.keys['e'] || this.keys['enter']) {
                    this.switchGameMode(portal.mode);
                    this.keys['e'] = false;
                    this.keys['enter'] = false;
                }
                return;
            }
        }
        
        this.hidePortalHint();
    }
    
    showPortalHint(label) {
        let hint = document.getElementById('portal-hint');
        if (!hint) {
            hint = document.createElement('div');
            hint.id = 'portal-hint';
            hint.className = 'portal-hint';
            document.body.appendChild(hint);
        }
        hint.textContent = `${label} — нажми E`;
        hint.style.display = 'block';
    }
    
    hidePortalHint() {
        const hint = document.getElementById('portal-hint');
        if (hint) hint.style.display = 'none';
    }
    
    switchGameMode(mode) {
        console.log(`🚪 Переход в режим: ${mode}`);
        
        // Очищаем текущую сцену
        this.clearScene();
        
        // Меняем режим
        this.gameMode = mode;
        
        // Сбрасываем состояние
        this.platforms = [];
        this.portals = [];
        this.maxHeight = 0;
        this.velocityX = 0;
        this.velocityY = 0;
        this.velocityZ = 0;
        this.isGrounded = false;
        this.isJumping = false;
        this.jumpCharging = false;
        this.jumpCharge = 0;
        
        // Создаём новый мир
        this.setupLights();
        this.createWorld();
        
        // Позиция собаки - выше чтобы не застревать
        if (this.dog) {
            if (mode === 'toTheMoon') {
                this.dog.position.set(0, 2, 0); // Выше стартовой платформы
            } else {
                this.dog.position.set(0, 0.5, 0);
            }
            this.dog.rotation.set(0, 0, 0);
            this.scene.add(this.dog);
        }
        
        // Обновляем UI
        this.updateModeUI();
    }
    
    clearScene() {
        // Удаляем все объекты кроме собаки
        const toRemove = [];
        this.scene.traverse((child) => {
            if (child !== this.dog && child !== this.scene && child.parent === this.scene) {
                toRemove.push(child);
            }
        });
        toRemove.forEach(obj => this.scene.remove(obj));
    }
    
    updateModeUI() {
        const info = document.querySelector('.controls-info');
        const heightDisplay = document.getElementById('heightDisplay');
        const jumpPower = document.getElementById('jumpPower');
        
        if (this.gameMode === 'hub') {
            if (info) info.innerHTML = `
                <p><strong>🏠 Хаб</strong></p>
                <p>WASD - движение</p>
                <p>1 - сесть | 2 - лечь | 3 - чесаться</p>
                <p>E - войти в портал</p>
            `;
            if (heightDisplay) heightDisplay.style.display = 'none';
            if (jumpPower) jumpPower.style.display = 'none';
        } else if (this.gameMode === 'toTheMoon') {
            if (info) info.innerHTML = `
                <p><strong>🚀 To The Moon!</strong></p>
                <p>WASD - движение</p>
                <p>ПРОБЕЛ - прыжок</p>
                <p>E - вернуться в хаб</p>
            `;
            if (heightDisplay) heightDisplay.style.display = 'block';
            if (jumpPower) jumpPower.style.display = 'none';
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
        this.updateMovement(delta);
        this.updateCamera();
        this.updateUI();
        this.renderer.render(this.scene, this.camera);
    }
    
    updateUI() {
        if (!this.dog) return;
        
        // Высота
        const height = Math.max(0, this.dog.position.y).toFixed(1);
        const currentHeightEl = document.getElementById('currentHeight');
        const maxHeightEl = document.getElementById('maxHeight');
        
        if (currentHeightEl) currentHeightEl.textContent = height;
        if (maxHeightEl) maxHeightEl.textContent = this.maxHeight.toFixed(1);
    }
}

window.addEventListener('DOMContentLoaded', () => new BadrikGame());
