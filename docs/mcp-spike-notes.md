# MCP Spike Notes: Інтеграція з Silpo MCP

- **Дата перевірки:** 2026-09-27
- **Виконавець:** Ображей Олександр Валерійович (Platform/QA Engineer & Integration Owner)
- **Ціль:** Перевірити доступність `https://mcp.silpo.ua/mcp`, дослідити протокол авторизації (OAuth 2.1 + PKCE) та визначити умови виклику інструментів (tools).

---

## 1. Топологія та метадані ендпоінтів

| Ендпоінт | Призначення | Статус перевірки |
|---|---|---|
| `https://mcp.silpo.ua/mcp` | Основний Streamable HTTP MCP сервер | `401 Unauthorized` (потребує валідного Bearer-токена) |
| `https://mcp.silpo.ua/.well-known/oauth-protected-resource/mcp` | RFC 9723 Resource Metadata | Працює (`200 OK`) |
| `https://mcp.silpo.ua/.well-known/oauth-authorization-server` | RFC 8414 Authorization Server Metadata | Працює (`200 OK`) |
| `https://mcp.silpo.ua/register` | RFC 7591 Dynamic Client Registration | Перевірено: успішно реєструє клієнта |
| `https://mcp.silpo.ua/authorize` | Авторизаційний ендпоінт | Перенаправляє (`302`) на `https://auth.silpo.ua/connect/authorize` |
| `https://mcp.silpo.ua/token` | Обмін code на Bearer token | Активний ендпоінт видачі токенів |

---

## 2. Результати перевірки OAuth 2.1 Flow

### 2.1. Метадані захищеного ресурсу
Виклик `GET /.well-known/oauth-protected-resource/mcp`:
```json
{
  "resource": "https://mcp.silpo.ua/mcp",
  "authorization_servers": ["https://mcp.silpo.ua"],
  "bearer_methods_supported": ["header"]
}
```

### 2.2. Метадані авторизаційного сервера
Виклик `GET /.well-known/oauth-authorization-server`:
```json
{
  "issuer": "https://mcp.silpo.ua",
  "authorization_endpoint": "https://mcp.silpo.ua/authorize",
  "token_endpoint": "https://mcp.silpo.ua/token",
  "registration_endpoint": "https://mcp.silpo.ua/register",
  "response_types_supported": ["code"],
  "response_modes_supported": ["query"],
  "grant_types_supported": ["authorization_code", "refresh_token"],
  "token_endpoint_auth_methods_supported": ["client_secret_basic", "client_secret_post", "none"],
  "code_challenge_methods_supported": ["plain", "S256"]
}
```

### 2.3. Динамічна реєстрація клієнта (DCR)
Успішно перевірено автоматичну реєстрацію клієнта через POST на `https://mcp.silpo.ua/register`:
```json
{
  "client_name": "Cooksi Dev",
  "redirect_uris": ["http://localhost:3000/api/auth/callback"]
}
```
Сервер успішно видає динамічний `client_id` та `client_secret` для подальшого проходження OAuth-авторизації.

### 2.4. Авторизація користувача
При зверненні до `https://mcp.silpo.ua/authorize` сервер повертає `302 Found` і перенаправляє на SSO Сільпо:
```text
https://auth.silpo.ua/connect/authorize?response_type=code&client_id=silpo--mcp-server&redirect_uri=https://mcp.silpo.ua/callback&scope=openid+offline_access+silpo--mcp-server&code_challenge=...&code_challenge_method=S256
```
Це означає, що доступ до MCP прив'язаний до реального облікового запису користувача Сільпо (через SMS / номер телефону / пароль).

---

## 3. Висновки для архітектури та команди

1. **Сервер живий і повністю відповідає специфікаціям:** Ендпоінт `mcp.silpo.ua` функціонує, підтримує сучасний OAuth 2.1 з PKCE (`S256`) та динамічну реєстрацію.
2. **Обмеження для автотестів / CI:** Оскільки для отримання токена потрібна інтерактивна взаємодія користувача з `auth.silpo.ua` (введення телефону/SMS), прямі запити до MCP у безголовому CI неможливі без попередньо збереженого refresh-токена або mock-режиму.
3. **Підтвердження fallback-стратегії:**
   * Локальний `MockCatalogAdapter` (`CATALOG_PROVIDER=mock`), створений у межах завдань Platform/QA, є критично важливим для забезпечення безперебійної розробки, CI-тестів та офлайн-демо.
   * Контракт `StoreCatalogPort` повністю ізолює доменний шар від прямої залежності від доступності зовнішнього API Сільпо.
