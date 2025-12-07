/*
 * fly-controller.js
 * Fly mechanics module. Provides a FlyController class to manage hold vs tap flying
 * and physics (ascend/descend, braking, and 'superman' rotation angle).
 * Usage example (in index.html):
 * import FlyController from './fly-controller.js';
 * const fly = new FlyController();
 * fly.attachPlayer(player1); // adds fly state to player
 * // then in your game loop call: fly.updatePlayer(player, inputFlags) to apply flight physics
 *
 * Input flags expected (object): { down: boolean, up: boolean, left: boolean, right: boolean, flyKey: boolean }
 *
 * The module does not assume anything about your Player class other than that it has
 * vx, vy, x, y, facing properties, and that you draw with a rotation property
 * (player.rotation) if you want to show the 'superman' rotation pose. We only write
 * player.rotation so integrate that in your Player.draw logic if you want the rotation.
 */

export default class FlyController {
    constructor(opts = {}) {
        opts = opts || {};
        this.ascendForce = opts.ascendForce || 0.62; // upward thrust per tick
        this.descendForce = opts.descendForce || 1.2; // downward thrust per tick
        this.maxAscendSpeed = opts.maxAscendSpeed || -8;
        this.maxDescendSpeed = opts.maxDescendSpeed || 12;
        this.holdThreshold = opts.holdThreshold || 300; // ms for distinguishing hold vs tap
        this.autoRelease = opts.autoRelease || 10000; // ms auto release hold
        this.brakeFrames = opts.brakeFrames || 16; // frames applying brake after releasing down
        this.rotationSpeed = opts.rotationSpeed || 0.18; // rotation smoothing
        this.rotationMax = opts.rotationMax || 0.9; // radians max tilt
        this.players = new WeakMap(); // store per-player state
    }

    attachPlayer(player) {
        if (!player) return;
        const state = {
            flyHoldTimer: null,
            flyPressed: false,
            holdActive: false,
            preHoldLevitating: false,
            flyStartTime: null,
            flyBraking: false,
            flyBrakeFrames: 0,
            rotation: 0
        };
        // initialize rotation if not set
        player.rotation = player.rotation || 0;
        this.players.set(player, state);
        // Provide convenience API on player for start/end hold
        player.startHold = () => this.startHold(player);
        player.endHold = () => this.endHold(player);
    }

    startHold(player) {
        if (!this.players.has(player)) this.attachPlayer(player);
        const state = this.players.get(player);
        state.flyPressed = true;
        state.preHoldLevitating = !!player.isLevitating;
        // reset auto-release time
        if (state.flyHoldTimer) clearTimeout(state.flyHoldTimer);
        state.flyHoldTimer = setTimeout(() => {
            if (state.flyPressed) {
                state.holdActive = true;
                player.isFlying = true; // start flying
                state.flyStartTime = Date.now();
            }
        }, this.holdThreshold);
        // Also set auto release safety
        if (state.autoReleaseTimer) clearTimeout(state.autoReleaseTimer);
        state.autoReleaseTimer = setTimeout(() => {
            // Auto release for safety
            state.holdActive = false;
            state.flyPressed = false;
            player.isFlying = false;
            state.flyStartTime = null;
        }, this.autoRelease);
    }

    endHold(player) {
        const state = this.players.get(player);
        if (!state) return;
        state.flyPressed = false;
        if (state.flyHoldTimer) { clearTimeout(state.flyHoldTimer); state.flyHoldTimer = null; }
        if (state.autoReleaseTimer) { clearTimeout(state.autoReleaseTimer); state.autoReleaseTimer = null; }
        if (state.holdActive) {
            state.holdActive = false;
            // restore levitation state
            player.isFlying = !!state.preHoldLevitating;
            state.preHoldLevitating = false;
        } else {
            // tap toggles levitation
            player.isLevitating = !player.isLevitating;
            player.isFlying = !!player.isLevitating;
            // If levitation is enabled, stop vertical velocity so player can hover
            if (player.isLevitating) {
                player.vy = 0;
            }
        }
        state.flyStartTime = null;
    }

    // Update player physics and rotation. Call this once per frame
    // input: {down, up, left, right, flyKey}
    updatePlayer(player, input = {}) {
        const state = this.players.get(player) || {};
        // setup defaults
        const down = !!input.down;
        const up = !!input.up;
        const left = !!input.left;
        const right = !!input.right;
        const flyKey = !!input.flyKey;

        // Determine active flying (hold or key or levitation)
        const activeHold = state.holdActive || flyKey;
        const levitateActive = !!player.isLevitating && !state.holdActive;
        const isActiveFlight = activeHold; // We apply ascend/descend only for active flight

        // If player started pressing down -> descending: cancel any braking
        if (down) {
            state.flyBraking = false; state.flyBrakeFrames = 0;
        }
        // Detect release down transition -> start braking
        if (!down && state.prevDown && isActiveFlight) {
            state.flyBraking = true; state.flyBrakeFrames = this.brakeFrames;
        }
        state.prevDown = down;

        // Detect fly key transition: if just pressed while descending, force a quick ascent and start active hold
        const flyJustPressed = flyKey && !state.prevFlyKey;
        if (flyJustPressed && player.vy > 1 && !isActiveFlight) {
            // We're falling and pressed fly: start active flight and give initial boost
            state.holdActive = true;
            player.isFlying = true;
            player.vy -= Math.max(this.ascendForce * 2.2, 6); // stronger impulse to snap into flight
            state.flyStartTime = Date.now();
        }
        state.prevFlyKey = flyKey;

        // Apply ascend/descend only if actively flying
        if (isActiveFlight) {
            // braking from release
            if (state.flyBraking && state.flyBrakeFrames > 0) {
                player.vy -= 2.5; // strong upward brake
                state.flyBrakeFrames -= 1;
                if (state.flyBrakeFrames <= 0) state.flyBraking = false;
            }

            if (down) {
                // start or continue descending
                player.vy += this.descendForce;
                if (player.vy > this.maxDescendSpeed) player.vy = this.maxDescendSpeed;
            } else {
                // if currently descending, do braking so you can change direction mid-air
                if (player.vy > 0.6) {
                    player.vy *= 0.5; // reduce descent quickly
                } else {
                    // ascend if not descending
                    player.vy -= this.ascendForce;
                }
                if (player.vy < this.maxAscendSpeed) player.vy = this.maxAscendSpeed;
            }
        } else if (levitateActive) {
            // gentle hover: damp vertical velocity
            player.vy *= 0.96;
            if (Math.abs(player.vy) < 0.6) player.vy = 0;
        }

        // Additional handling: allow pressing UP to provide a direct ascend impulse while flying or levitating (not just during jump)
        if (up && (isActiveFlight || levitateActive)) {
            // small impulse upward for responsive control when pressing up
            player.vy -= this.ascendForce * 1.2;
            if (player.vy < this.maxAscendSpeed) player.vy = this.maxAscendSpeed;
        }

        // Allow a gentle sideways control while flying; add damping when no input
        if (left) {
            const gs = (typeof game !== 'undefined' && game.gameSpeed) ? game.gameSpeed : 1.0;
            player.vx -= 0.8 * gs; // sideways thrust while flying (scaled by gameSpeed)
            player.facing = -1;
        } else if (right) {
            const gs = (typeof game !== 'undefined' && game.gameSpeed) ? game.gameSpeed : 1.0;
            player.vx += 0.8 * gs;
            player.facing = 1;
        } else {
            // no horizontal input: apply damping for more responsive stops in air
            // but only when actively flying or levitating to avoid harsh stops on ground
            if (isActiveFlight || levitateActive) {
                player.vx *= 0.85;
                if (Math.abs(player.vx) < 0.2) player.vx = 0;
            }
        }

        // Compute rotation for superman pose
        // Rotation is influenced by vertical velocity and horizontal facing
        // rotation influenced by vertical velocity and some horizontal velocity as tilt
        let targetAngle = -player.vy / 12 + (player.vx * 0.02);
        targetAngle = Math.max(-this.rotationMax, Math.min(this.rotationMax, targetAngle));
        // Smooth the rotation
        player.rotation = player.rotation + (targetAngle - (player.rotation || 0)) * this.rotationSpeed;

        // Keep a short safety for velocities
        if (!isFinite(player.vx) || Math.abs(player.vx) > 2000) player.vx = 0;
        if (!isFinite(player.vy) || Math.abs(player.vy) > 2000) player.vy = 0;
    }

    // Utility: detach player (clear timers)
    detachPlayer(player) {
        const state = this.players.get(player);
        if (!state) return;
        if (state.flyHoldTimer) clearTimeout(state.flyHoldTimer);
        if (state.autoReleaseTimer) clearTimeout(state.autoReleaseTimer);
        this.players.delete(player);
    }
}
