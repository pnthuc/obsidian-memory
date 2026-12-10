<p align="center">
  <img src="assets/logo.svg" width="96" height="96" alt="Obsidian Memory logo" />
</p>

<h1 align="center">Obsidian Memory</h1>

<p align="center">
  <strong>Bộ nhớ dài hạn lưu ngay trên Obsidian Vault cho AI coding agent — minh bạch, cô lập thư mục <code>Memory/</code>, 0 dependency.</strong>
</p>

<p align="center">
  <a href="README.md">English</a> &middot; <strong>Tiếng Việt</strong>
</p>

---

## Tính năng cốt lõi

1. **Cô lập cứng thư mục `Memory/`:** Agent chỉ đọc, đánh chỉ mục, tạo `[[wikilinks]]` và ghi bên trong `<Vault>/Memory/`. Tuyệt đối không đụng hay đọc nhầm ghi chú cá nhân cũ bên ngoài trừ khi bạn chỉ đích danh.
2. **Tiết kiệm Context (Progressive Disclosure):** Rule luôn bật (`rules/AGENTS.md`) gọn dưới 15 dòng. Đầu phiên agent chỉ đọc `INDEX.md` (<120 dòng) rồi mở đúng 1–2 ghi chú liên quan (`user-profile.md`, `projects/<slug>.md`).
3. **Cập nhật tại chỗ, không xả log dài dòng:** Ghi chú Markdown có YAML frontmatter và `[[wikilinks]]` gọn gàng, hiển thị đẹp trên Obsidian Graph View; sửa/gộp trực tiếp thông tin mới thay vì nối nhật ký từng ngày.
4. **CLI Node.js 0-dependency & Chốt kiểm toán (`audit`):**
   - Tự động dò Obsidian Vault đang mở qua `obsidian.json` trên Windows, macOS và Linux (gồm cả Flatpak).
   - Lệnh `audit` tự động phát hiện link hỏng hoặc trỏ ra ngoài `Memory/`, ghi chú mồ côi chưa gắn vào `INDEX.md`, và quét chống lộ secret/PII (API key, JWT, email, SĐT / số tài khoản 10–16 số).

## Cài đặt nhanh

### Cách 1: Antigravity (Plugin đầy đủ gồm Rule luôn bật + 2 Skills)

Trên Windows PowerShell:

```powershell
git clone https://github.com/pnthuc/obsidian-memory.git "$env:USERPROFILE\.gemini\config\plugins\obsidian-memory"
agy plugin validate "$env:USERPROFILE\.gemini\config\plugins\obsidian-memory" --strict
```

Trên macOS / Linux:

```bash
git clone https://github.com/pnthuc/obsidian-memory.git ~/.gemini/config/plugins/obsidian-memory
agy plugin validate ~/.gemini/config/plugins/obsidian-memory --strict
```

### Cách 2: `npx skills` (Claude Code, Codex, Cursor, Gemini CLI, Copilot)

```bash
npx skills add pnthuc/obsidian-memory -g -y
```

### Khởi tạo lần đầu

```bash
node skills/obsidian-memory/scripts/obsidian-memory.mjs detect --json
node skills/obsidian-memory/scripts/obsidian-memory.mjs init --json
node skills/obsidian-memory/scripts/obsidian-memory.mjs audit --json
```

Lệnh `init` tạo `<Vault>/Memory/` (`INDEX.md`, `user-profile.md`, `projects/`) mà không ghi đè file có sẵn và lưu đường dẫn cấu hình vào `~/.config/obsidian-memory/config.json`.

## Chạy kiểm thử

```bash
node --test tests/obsidian-memory.test.mjs
```

## Giấy phép

[MIT](LICENSE)
