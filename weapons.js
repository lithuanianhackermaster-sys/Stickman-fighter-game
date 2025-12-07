export function pistolShot(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 };
    const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
    const bullet = {
        x: hand.x,
        y: hand.y,
        vx: player.facing * (14 * gs),
        vy: 0,
        size: 6,
        damage: 10,
        owner: player.id,
        type: 'bullet'
    };
    game.projectiles.push(bullet);
        // apply a quick cooldown to prevent spamming and a small recoil
        player.attackCooldown = Math.max(6, Math.floor(16 / gs));
        player.vx -= player.facing * (0.6 * gs);
    game.addParticles(bullet.x - player.facing * 6, bullet.y, '#ffd', 8);
    game.addParticles(bullet.x, bullet.y, '#222', 4);
    if (game.playSfx) game.playSfx('attack');
}

export function bowShot(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 };
    const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
    const arrow = {
        x: hand.x,
        y: hand.y,
        vx: player.facing * (12 * gs),
        vy: -1.5 * gs,
        size: 8,
        damage: 14,
        owner: player.id,
        type: 'arrow'
    };
    game.projectiles.push(arrow);
        player.attackCooldown = Math.max(6, Math.floor(28 / gs));
    game.addParticles(arrow.x - player.facing * 6, arrow.y, '#E7C07B', 6);
    if (game.playSfx) game.playSfx('attack');
}

export function laserBeam(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 };
    const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
    const beam = {
        x: hand.x,
        y: hand.y,
           vx: player.facing * (34 * gs),
           vy: 0,
           size: 18,
           damage: 24,
        owner: player.id,
        type: 'beam',
           life: 24
    };
    game.projectiles.push(beam);
    // beam emits from player's hand; add a stronger glow from the hand
    const glowHand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + player.width/2, y: player.y + player.height/2 };
    game.addParticles(glowHand.x, glowHand.y, '#00ffff', 18);
    // consume the laser weapon after use and add a longer cooldown
    player.weapon = null;
    player.attackCooldown = Math.max(12, Math.floor(60 / gs));
    const lbl = document.getElementById(player.id + 'Label');
    if (lbl) { lbl.textContent = player.id === 'player1' ? 'Player 1' : 'Player 2'; }
    if (game.playSfx) game.playSfx('special');
}

export function nimbusStaff(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 - 20 };
    const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
    const orb = {
        x: hand.x,
        y: hand.y - 20,
        vx: player.facing * (2 * gs),
        vy: -1 * gs,
        size: 18,
        damage: 10,
        owner: player.id,
        type: 'nimbus',
           life: 140
    };
    game.projectiles.push(orb);
    player.attackCooldown = Math.max(10, Math.floor(40 / gs));
    game.addParticles(orb.x, orb.y, '#88e0ff', 16);
    if (game.playSfx) game.playSfx('special');
}

export function shotgunShot(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 };
    const pellets = 7;
    const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
    for (let i = 0; i < pellets; i++) {
        const spread = (Math.random() - 0.5) * 0.4; // radians
        const speed = (14 + Math.random() * 2) * gs;
        const vx = Math.cos(spread) * speed * player.facing;
        const vy = Math.sin(spread) * -2 + (Math.random() - 0.5) * 0.6;
            const pellet = { x: hand.x, y: hand.y, vx: vx, vy: vy, size: 6, damage: 7, owner: player.id, type: 'pellet' };
        game.projectiles.push(pellet);
        game.addParticles(pellet.x - player.facing * 6, pellet.y, '#ffddaa', 4);
    }
    // brief cooldown and sound
    player.attackCooldown = Math.max(10, Math.floor(38 / gs));
    if (game.playSfx) game.playSfx('attack');
}

export function grenadeThrow(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 };
        const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
        const grenade = { x: hand.x, y: hand.y, vx: player.facing * (8 * gs), vy: -6 * gs, size: 12, damage: 36, owner: player.id, type: 'grenade', life: 90, explodeOnImpact: true, bounces: 2 };
    game.projectiles.push(grenade);
    // grenades are heavier - add longer cooldown
    player.attackCooldown = Math.max(12, Math.floor(60 / gs));
    if (game.playSfx) game.playSfx('special');
}

export function rocketLaunch(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 };
        const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
        const rocket = { x: hand.x, y: hand.y, vx: player.facing * (10 * gs), vy: -1.5 * gs, size: 10, damage: 48, owner: player.id, type: 'rocket', life: 240, homing: 40 };
    game.projectiles.push(rocket);
    player.attackCooldown = Math.max(14, Math.floor(70 / gs));
    if (game.playSfx) game.playSfx('special');
}

export function flamethrowerBurst(player, game) {
    const hand = (typeof player.getHandPos === 'function') ? player.getHandPos() : { x: player.x + (player.facing > 0 ? player.width : 0), y: player.y + player.height/2 };
    // spawn a cone of flame short-lived projectiles
    const gs = (game && game.gameSpeed) ? game.gameSpeed : 1.0;
    for (let i = -3; i <= 3; i++) {
        const angle = i * 0.12; // spread angle
        const vx = (Math.cos(angle) * 8 + (Math.random() - 0.5) * 0.6) * player.facing * gs;
        const vy = Math.sin(angle) * -2 + (Math.random() - 0.2) * 0.2;
            const flame = { x: hand.x, y: hand.y, vx, vy, size: 12, damage: 6, owner: player.id, type: 'flame', life: 22 };
        game.projectiles.push(flame);
    }
    // short cooldown for burst
    player.attackCooldown = Math.max(8, Math.floor(32 / gs));
    if (game.playSfx) game.playSfx('attack');
}

export default { pistolShot, bowShot, laserBeam, nimbusStaff, shotgunShot, grenadeThrow, rocketLaunch, flamethrowerBurst };