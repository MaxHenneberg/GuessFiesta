// Primary effect at rank 1 in the German client 9.7.7. See README for the classification rules.
// Group-only effects take precedence over radius. Secondary hits do not change the initial target.
const groups = {
  Einzelziel: [
    'AimingShot', 'BackStab', 'BashStrike', 'BattleBlow', 'BenTear', 'Benediction', 'Binding', 'Bleach',
    'Blind', 'BombDispel', 'BombShot', 'BoneArrow', 'Burden', 'ChainArrow', 'ChainLightning',
    'ChainOfRedemption', 'CrushStrike', 'CurseMagic', 'DaemonArrow', 'DarknessProtection',
    'DeadlyBlessing', 'DeepFire', 'Deeper', 'DegroSlash', 'Discharge', 'DispelMagic', 'DispelPillar',
    'DispelPurge', 'DispelTrick', 'Distant', 'DivineShield', 'DrainMind', 'FatalBlow', 'FatalCondition',
    'FatalShadow', 'FinalDynastBlood', 'FireBall', 'FireBolt', 'FitBlood', 'FitPoison', 'Flourish',
    'FragranceOfPoison', 'GreatCure', 'GreatHeal', 'HarmDefect', 'Heal', 'HeroStrike', 'IceBlast',
    'IceBolt', 'ImpactLight', 'Judge', 'LightBlast', 'LightMark', 'LightShield', 'LightStrike',
    'LightTouch', 'LightningBolt', 'LightningWave', 'MagicBall', 'MagicMissile', 'ManaBurn',
    'Mesmerize', 'Metamorphosis', 'MightyChop', 'MightyPunch', 'Neutralization', 'NorthBreeze',
    'NorthTear', 'PoisonShot', 'PowerBenTear', 'PowerDrain', 'PowerHit', 'PowerNorthBreeze',
    'PowerNorthTear', 'PowerShot', 'PsychicBlunt', 'PsychicChop', 'PuryImpact', 'Rebirth', 'Recoup',
    'RedSlash', 'Release', 'Restore', 'ReverseOrder', 'Revival', 'SafeProtection', 'SeverBone',
    'ShockEnemy', 'SlowShot', 'SnearKick', 'SpiralArrow', 'StealEnchant', 'SuddenSlash', 'TomaHawk',
    'Treat', 'TripleHit', 'UtmostArrow', 'Wield',
  ],
  Selbst: [
    'Blink', 'Buckler', 'ChainCasting', 'ContinueBlade', 'CrossCasting', 'CrossCounter', 'Dash',
    'DynastyCombo', 'ExpandingPower', 'HawkTalon', 'Hide', 'HitProtection', 'LightArmor', 'LightJump',
    'MagicalSphere', 'MightySoul', 'MoonLight', 'NatureCasting', 'Neglect', 'NobleFrgrance',
    'PerfectBody', 'ResistBlood', 'ResistCurse', 'ResistPoison', 'SpeedShield', 'SunLight', 'Violence',
    'VitalConversion',
  ],
  Fläche: [
    'Advent', 'BodyForce', 'BurnPain', 'CrossDrop', 'Detect', 'DispelField', 'ElectricShock', 'Entrap',
    'FatalJump', 'FatalShout', 'FinalLight', 'FinalSwordForce', 'FirePole', 'FrostNova', 'GreatSwing',
    'GroundStrike', 'HorrorForce', 'IceField', 'Inferno', 'LightBurst', 'LightExplosion', 'LightShot',
    'LightWind', 'MagicBurst', 'Meteor', 'MoraleDecrease', 'MultiBloodShot', 'MultiShot',
    'PiercingGuard', 'PowerWeaponBlast', 'Purification', 'SnearShout', 'SpiritFog', 'SwordForce',
    'ThunderBolt', 'WeaponBlast', 'WindyRaid', 'WolfClaw',
  ],
  Gruppe: [
    'BattleCry', 'Blessing', 'ExplosionNova', 'HolySmite', 'LegelsBlessing', 'LightField', 'LightOrb',
    'MentalShout', 'MultiProtect', 'Sacrifice', 'SilverLining', 'Volley', 'WindCharge',
  ],
  Beschwörung: [
    'Summon',
  ],
};

export const skillTargets = new Map();
for (const [target, ids] of Object.entries(groups)) {
  for (const id of ids) {
    if (skillTargets.has(id)) throw new Error('Doppelte Zielart für ' + id);
    skillTargets.set(id, target);
  }
}
