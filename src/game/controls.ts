export type ControlAction =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'dash'
  | 'nova';

export type KeyBindings = Record<ControlAction, string>;

export interface ControlActionDef {
  id: ControlAction;
  label: string;
  group: 'movement' | 'ability';
  description: string;
}

export const CONTROL_ACTION_DEFS: ControlActionDef[] = [
  { id: 'moveUp', label: 'Move Up', group: 'movement', description: 'Thrust upward' },
  { id: 'moveDown', label: 'Move Down', group: 'movement', description: 'Thrust downward' },
  { id: 'moveLeft', label: 'Move Left', group: 'movement', description: 'Strafe left' },
  { id: 'moveRight', label: 'Move Right', group: 'movement', description: 'Strafe right' },
  { id: 'dash', label: 'Dash', group: 'ability', description: 'Invulnerable burst & blade slash' },
  { id: 'nova', label: 'Nova Burst', group: 'ability', description: 'Unleash charged radial blast' },
];

export const DEFAULT_KEYBINDINGS: KeyBindings = {
  moveUp: 'KeyW',
  moveDown: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  dash: 'Space',
  nova: 'KeyQ',
};

export const ARROW_PRESET_KEYBINDINGS: KeyBindings = {
  moveUp: 'ArrowUp',
  moveDown: 'ArrowDown',
  moveLeft: 'ArrowLeft',
  moveRight: 'ArrowRight',
  dash: 'Space',
  nova: 'KeyQ',
};

export const ESDF_PRESET_KEYBINDINGS: KeyBindings = {
  moveUp: 'KeyE',
  moveDown: 'KeyD',
  moveLeft: 'KeyS',
  moveRight: 'KeyF',
  dash: 'Space',
  nova: 'KeyA',
};

const RESERVED_KEY_CODES = new Set([
  'Escape',
  'Tab',
  'Enter',
  'NumpadEnter',
  'MetaLeft',
  'MetaRight',
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'ContextMenu',
  'PrintScreen',
  'Pause',
]);

const ACTION_KEYS: ControlAction[] = [
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'dash',
  'nova',
];

export function isReservedKeyCode(code: string): boolean {
  return RESERVED_KEY_CODES.has(code);
}

export function sanitizeKeybindings(raw: unknown): KeyBindings {
  const result: KeyBindings = { ...DEFAULT_KEYBINDINGS };
  if (!raw || typeof raw !== 'object') {
    return result;
  }

  const input = raw as Partial<Record<ControlAction, unknown>>;
  const used = new Set<string>();

  for (const action of ACTION_KEYS) {
    const val = input[action];
    if (
      typeof val === 'string' &&
      val.length > 0 &&
      val.length <= 24 &&
      !isReservedKeyCode(val) &&
      !used.has(val)
    ) {
      result[action] = val;
      used.add(val);
    } else {
      used.add(result[action]);
    }
  }

  // Reconcile any collision between fallback defaults and custom entries
  const seen = new Set<string>();
  for (const action of ACTION_KEYS) {
    if (seen.has(result[action])) {
      const fallbackPool = [
        DEFAULT_KEYBINDINGS[action],
        'KeyW',
        'KeyS',
        'KeyA',
        'KeyD',
        'Space',
        'KeyQ',
        'KeyE',
        'ShiftLeft',
        'ArrowUp',
        'ArrowDown',
        'ArrowLeft',
        'ArrowRight',
      ];
      const replacement = fallbackPool.find((c) => !seen.has(c)) || `Custom_${action}`;
      result[action] = replacement;
    }
    seen.add(result[action]);
  }

  return result;
}

export function assignKeybinding(
  current: KeyBindings,
  action: ControlAction,
  rawCode: string
): { bindings: KeyBindings; swappedWith: ControlAction | null; error?: string } {
  const code = rawCode.trim();
  if (!code || code.length > 24) {
    return { bindings: current, swappedWith: null, error: 'Unsupported key.' };
  }
  if (isReservedKeyCode(code)) {
    return {
      bindings: current,
      swappedWith: null,
      error: `${formatKeyCodeLabel(code)} is reserved for system navigation.`,
    };
  }

  const prevCode = current[action];
  if (prevCode === code) {
    return { bindings: current, swappedWith: null };
  }

  const next: KeyBindings = { ...current };
  let swappedWith: ControlAction | null = null;

  for (const other of ACTION_KEYS) {
    if (other !== action && next[other] === code) {
      next[other] = prevCode;
      swappedWith = other;
      break;
    }
  }

  next[action] = code;
  return { bindings: next, swappedWith };
}

export function formatKeyCodeLabel(code: string): string {
  if (!code) return '?';
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (code.startsWith('Numpad')) {
    return `Num ${code.slice(6)}`;
  }
  switch (code) {
    case 'Space':
      return 'Space';
    case 'ShiftLeft':
      return 'L-Shift';
    case 'ShiftRight':
      return 'R-Shift';
    case 'ControlLeft':
      return 'L-Ctrl';
    case 'ControlRight':
      return 'R-Ctrl';
    case 'AltLeft':
      return 'L-Alt';
    case 'AltRight':
      return 'R-Alt';
    case 'ArrowUp':
      return 'Up';
    case 'ArrowDown':
      return 'Down';
    case 'ArrowLeft':
      return 'Left';
    case 'ArrowRight':
      return 'Right';
    case 'Backspace':
      return 'Bksp';
    case 'Backquote':
      return '`';
    case 'BracketLeft':
      return '[';
    case 'BracketRight':
      return ']';
    case 'Backslash':
      return '\\';
    case 'Semicolon':
      return ';';
    case 'Quote':
      return "'";
    case 'Comma':
      return ',';
    case 'Period':
      return '.';
    case 'Slash':
      return '/';
    case 'Minus':
      return '-';
    case 'Equal':
      return '=';
    default:
      return code;
  }
}

export function formatShortHudKey(code: string): string {
  switch (code) {
    case 'Space':
      return 'SPC';
    case 'ShiftLeft':
    case 'ShiftRight':
      return 'SHF';
    case 'ControlLeft':
    case 'ControlRight':
      return 'CTL';
    case 'AltLeft':
    case 'AltRight':
      return 'ALT';
    case 'ArrowUp':
      return 'UP';
    case 'ArrowDown':
      return 'DN';
    case 'ArrowLeft':
      return 'LT';
    case 'ArrowRight':
      return 'RT';
    default: {
      const label = formatKeyCodeLabel(code);
      return label.length <= 4 ? label.toUpperCase() : label.slice(0, 4).toUpperCase();
    }
  }
}

export function formatMovementSummary(bindings: KeyBindings): string {
  const isDefaultWasd =
    bindings.moveUp === 'KeyW' &&
    bindings.moveLeft === 'KeyA' &&
    bindings.moveDown === 'KeyS' &&
    bindings.moveRight === 'KeyD';
  if (isDefaultWasd) return 'WASD';

  const isArrows =
    bindings.moveUp === 'ArrowUp' &&
    bindings.moveLeft === 'ArrowLeft' &&
    bindings.moveDown === 'ArrowDown' &&
    bindings.moveRight === 'ArrowRight';
  if (isArrows) return 'Arrows';

  return `${formatKeyCodeLabel(bindings.moveUp)}${formatKeyCodeLabel(bindings.moveLeft)}${formatKeyCodeLabel(bindings.moveDown)}${formatKeyCodeLabel(bindings.moveRight)}`;
}

export function isBoundControlCode(bindings: KeyBindings, code: string): boolean {
  return ACTION_KEYS.some((a) => bindings[a] === code);
}

export type TouchControlsMode = 'auto' | 'always' | 'off';

export function sanitizeTouchMode(raw: unknown): TouchControlsMode {
  if (raw === 'always' || raw === 'off' || raw === 'auto') {
    return raw;
  }
  return 'auto';
}

export function detectTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touchPoints = typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0;
  const onTouch = 'ontouchstart' in window;
  return Boolean(coarse || touchPoints || onTouch);
}

