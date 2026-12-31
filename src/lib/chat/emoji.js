// The emoji picker's own list: enough to talk, small enough to open at once.
export const EMOJI = [
  ['😀', '😀 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😛 😜 🤪 🤗 🤭 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 🙄 😏 😒 😬 😌 😔 😪 😴 😷 🤒 🥵 🥶 🥴 😵 🤯 🥳 😎 🤓 🧐 😕 😟 😮 😲 😳 🥺 😨 😰 😥 😢 😭 😱 😖 😞 😩 😫 🥱 😤 😡 🤬 😈 💀 💩 🤡 👻 👽 🤖'],
  ['👋', '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🤝 🙏 ✍️ 💪 🧠 👀 👁️ 👅 👄 🙋 🙆 🙅 🤷 🤦 🙇 🏃 💃 🕺'],
  ['❤️', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❤️‍🔥 💕 💞 💓 💗 💖 💘 💝 💯 💢 💥 💫 💦 💨 💬 💤 ✨ ⭐ 🌟 🔥 ⚡ 🎉 🎊 ✅ ❌ ❓ ❗ ⚠️ 🔴 🟢 🔵'],
  ['🎬', '🎬 🎥 📺 🎮 🕹️ 🎧 🎤 🎵 🎶 🎸 📖 📚 🎨 🏆 🥇 🎯 🎲 ♟️ ⚽ 🏀 🏐 🥊 🥋 ⚔️ 🗡️ 🛡️ 🏹 👑 💎 🔮 🧿 🎭 🍿 📱 💻 ⌚ 📷 💡 📌 🔒 🔑 🎁'],
  ['🐱', '🐱 🐶 🦊 🐻 🐼 🐨 🐯 🦁 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦅 🦉 🐺 🐴 🦄 🐝 🦋 🐢 🐍 🐉 🐙 🐬 🐳 🦈 🌸 🌹 🌻 🌴 🍀 🍁 🍂 🌙 ☀️ ⛅ 🌧️ ❄️ 🌊 🌈'],
  ['🍜', '🍜 🍣 🍙 🍥 🍡 🍱 🍔 🍕 🌮 🌯 🥙 🍟 🍗 🥩 🥚 🧀 🥗 🍞 🥐 🍎 🍌 🍉 🍇 🍓 🥭 🍍 🍰 🎂 🍩 🍪 🍫 🍭 🍦 ☕ 🍵 🧃 🥤 🧋'],
].map(([icon, all]) => ({ icon, all: all.split(' ') }));

const KEY = 'zord_chat_emoji';
export const recentEmoji = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]').slice(0, 24); } catch { return []; } };
export function usedEmoji(e) { try { localStorage.setItem(KEY, JSON.stringify([e, ...recentEmoji().filter((x) => x !== e)].slice(0, 24))); } catch { /* full */ } }
