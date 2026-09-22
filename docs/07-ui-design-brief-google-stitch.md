# Cooksi UI Design Brief for Google Stitch

## How to use this file

Paste this entire Markdown document into Google Stitch as the project prompt. Generate a coherent responsive web application, not a collection of unrelated concept screens. Keep the same visual language, component styles, spacing, and content across every screen.

The first delivery should prioritize a presentable clickable prototype for the main user journey. Do not add features outside this brief.

## Product summary

Design a responsive web application named **Cooksi**. Cooksi helps a person choose what to cook based on their budget, available kitchen appliances, cooking time, nutrition goal, allergies, excluded foods, and products available in a selected Silpo store or a demo catalog.

The product should feel:

- warm and food-oriented;
- calm rather than clinical;
- friendly to students and young professionals;
- trustworthy when showing prices, nutrition, allergens, and cart actions;
- simple enough to complete the main setup in 2–3 minutes.

The interface language must be **Ukrainian**. Use the exact Ukrainian labels provided in this brief unless a small grammatical adjustment improves clarity.

## Main prototype goal

Create one continuous user flow:

1. Welcome screen.
2. Store selection.
3. Kitchen and budget settings.
4. Nutrition goal and restrictions.
5. Review before planning.
6. Planning progress.
7. Meal plan results.
8. Dish and product details.
9. Product replacement.
10. Cart review and explicit confirmation.
11. Success state.

The primary demo scenario is:

- student;
- one dinner for two servings;
- budget: 250 UAH;
- cooking time: up to 30 minutes;
- available appliances: stove and microwave;
- priority: more protein;
- allergen restriction: peanuts;
- selected mode: demo profile;
- data source: Silpo MCP when available, demo catalog as fallback.

## Brand direction

### Brand personality

Cooksi should look like a modern meal-planning companion. It should not look like a supermarket site, medical dashboard, calorie tracker, restaurant delivery app, or enterprise admin panel.

Use soft organic forms, rounded cards, restrained shadows, warm food photography, and clear hierarchy. The interface should feel fresh and appetizing without becoming childish.

### Logo direction

Create a simple Cooksi wordmark. Use a lowercase or softly rounded title case treatment. Add a minimal symbol that combines one of these ideas:

- leaf and spoon;
- bowl and small sprout;
- letter C with a subtle plate shape.

Do not imitate the Silpo logo. Do not imply an official partnership with Silpo. Silpo should only appear as the selected catalog provider.

## Color system

Use a warm pastel mint and beige palette inspired by the existing Cooksi presentation. The exact presentation file was not available when this brief was prepared, so this palette is the working implementation palette and may later be adjusted from the original slides.

### Core colors

| Token | HEX | Usage |
| --- | --- | --- |
| `background` | `#F7F2E8` | Main warm oat page background |
| `surface` | `#FFFDF8` | Cards, forms, modals, elevated surfaces |
| `surface-muted` | `#EFE8DA` | Secondary panels and quiet grouped content |
| `mint-100` | `#E1EFE5` | Selected card backgrounds, tags, large soft areas |
| `mint-200` | `#C9E2D1` | Decorative shapes and hover backgrounds |
| `mint-500` | `#78A98B` | Illustrative mint accent and secondary controls |
| `mint-700` | `#356B4D` | Primary button, active navigation, accessible links |
| `mint-800` | `#274F3A` | Primary button hover and strong green text |
| `beige-300` | `#E5D6BF` | Dividers, neutral chips, warm decorative blocks |
| `peach-300` | `#F3B495` | Food-related accent, highlights, illustration details |
| `butter-300` | `#F2D58C` | Price and budget highlights used sparingly |
| `tomato-500` | `#C96D5D` | Warnings and over-budget accents |
| `text-primary` | `#26352C` | Main text and headings |
| `text-secondary` | `#667168` | Supporting text and metadata |
| `border` | `#D9D3C7` | Input and card borders |
| `success` | `#4F7A5E` | Confirmed and available states |
| `warning` | `#A86F26` | Warning text on a pale butter background |
| `error` | `#B5544B` | Errors and allergen blocking states |

### Semantic color rules

- Use `mint-700` with white text for the main action.
- Use pale mint backgrounds with dark green text for selected and successful states.
- Use peach only as a warm supporting accent, never for long body text.
- Use butter yellow for price and budget emphasis, not for primary actions.
- Use red only for errors, allergen risk, destructive actions, or an unresolved budget problem.
- Never use low-contrast pastel text on a pastel background.
- Keep large page areas beige or off-white. Avoid pure white full-screen backgrounds.
- Avoid strong gradients. If a gradient is used in a hero illustration, keep it extremely subtle between `#F7F2E8` and `#E1EFE5`.

## Typography

Use a friendly contemporary sans-serif system:

- Headings: **Manrope**, weight 600–700.
- Body and controls: **Inter**, weight 400–600.
- Fallback: `system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`.

Desktop type scale:

- Display heading: 52 px, 60 px line height.
- Page heading: 36 px, 44 px line height.
- Section heading: 24 px, 32 px line height.
- Card heading: 18 px, 26 px line height.
- Body: 16 px, 24 px line height.
- Small metadata: 13–14 px, 18–20 px line height.

Mobile type scale:

- Display heading: 36 px, 42 px line height.
- Page heading: 28 px, 36 px line height.
- Section heading: 21 px, 28 px line height.
- Body: 16 px, 24 px line height.
- Small metadata: no smaller than 13 px.

Avoid condensed fonts, handwritten fonts, excessive all caps, and oversized marketing text inside application screens.

## Layout and spacing

### Desktop

- Artboard: 1440 px wide.
- Main content max width: 1200 px.
- Use a 12-column grid with 24 px gutters.
- Outer horizontal padding: 48–64 px.
- Application header height: approximately 72 px.
- Forms should usually use a 7/5 split: form content on the left, contextual summary or food visual on the right.
- Results may use a 3-column card grid, with the recommended dish receiving slightly more visual emphasis.

### Mobile

- Artboard: 390 px wide.
- Horizontal padding: 16 px.
- Use a single-column layout.
- Keep the primary action in a sticky bottom action area when a screen contains a long form.
- Bottom action area must not cover content.
- Modals become bottom sheets when appropriate.

### Spacing and shape

- Base spacing unit: 8 px.
- Common gaps: 8, 12, 16, 24, 32, 48, 64 px.
- Main card radius: 20 px.
- Input and small card radius: 12–14 px.
- Pill radius: 999 px.
- Primary button height: 48–52 px.
- Input height: 48 px minimum.
- Touch targets: at least 44 × 44 px.
- Shadows: soft and minimal, such as `0 10px 30px rgba(38, 53, 44, 0.08)`.
- Prefer borders and background contrast over heavy shadows.

## Image and illustration direction

Use warm editorial food photography with natural daylight:

- overhead or 45-degree views;
- simple ceramic plates and bowls;
- beige linen or warm stone surface;
- mint napkin or herb accents;
- realistic portions and ingredients;
- no fast-food styling;
- no dark restaurant lighting;
- no visible third-party trademarks.

Use one strong food image per major screen at most. Do not fill every card with a different stock photo. Result cards may use consistent 4:3 dish images.

Decorative illustration shapes can resemble soft leaves, peas, grains, herb sprigs, or abstract plate forms. Keep them subtle and do not reduce readability.

## Navigation model

Desktop header:

- Cooksi logo on the left.
- Links: `Створити план`, `Мої плани`, `Налаштування`.
- Catalog provider status on the right.
- Small profile/avatar control.

Mobile header:

- Cooksi logo.
- Compact provider status dot.
- Menu button.

During onboarding, simplify the header and show a four-step progress indicator:

1. `Магазин`
2. `Кухня`
3. `Цілі`
4. `Перевірка`

The progress indicator must show both the current step and the text label. Do not rely on color alone.

## Reusable components

Create a consistent component system for all screens.

### Buttons

Primary button:

- dark mint background;
- white label;
- optional right arrow icon;
- clear hover, pressed, focus, and disabled states.

Secondary button:

- off-white or transparent background;
- dark mint border and label.

Tertiary action:

- text link with underline on hover;
- used for `Змінити`, `Детальніше`, and navigation back.

Dangerous or external write action:

- use the primary style only after the confirmation screen clearly explains the action;
- never add products to the cart from a small icon-only control.

### Inputs

Design labeled inputs with visible helper or error text:

- text field;
- address search field;
- number input with suffix such as `грн`, `хв`, or `порції`;
- select;
- segmented control;
- checkbox card;
- radio card;
- removable tag input for excluded products;
- search field with results dropdown.

Never use placeholder text as the only label.

### Option cards

Use icon cards for appliances and goals. Each card includes:

- simple line icon;
- short label;
- visible selected state with checkmark;
- keyboard focus state.

Appliance options:

- `Плита`
- `Духовка`
- `Мікрохвильовка`
- `Мультиварка`
- `Аерогриль`
- `Електрочайник`
- `Блендер`
- `Холодильник`

### Status badges

Create distinct badges for:

- `Silpo MCP`
- `Демо-каталог`
- `Дані оновлено щойно`
- `Орієнтовні дані`
- `Немає даних`
- `У межах бюджету`
- `Перевищує бюджет`
- `Потрібна перевірка алергенів`

Badges must always contain text, not only color or an icon.

### Meal card

Each meal result card includes:

- 4:3 dish image;
- title;
- short explanation of why it fits;
- preparation time;
- required appliances;
- calories and protein with a visible data-source label;
- final package-based price;
- budget difference;
- `Переглянути страву` button.

The recommended card may use a small `Рекомендуємо` badge. Do not make the other options look disabled.

### Product row

Each product row includes:

- thumbnail;
- product name;
- package size;
- number of packages;
- required ingredient amount;
- leftover amount when relevant;
- unit price;
- line total;
- availability;
- `Замінити` action.

Make the distinction between recipe amount and purchased package quantity very clear.

### Information callouts

Use compact callouts for:

- demo profile explanation;
- nutrition source explanation;
- exact address privacy note;
- allergen verification warning;
- catalog fallback information.

Callouts should feel helpful, not alarming, unless the action is actually blocked.

## Screen specifications

### Screen 1: Welcome

Purpose: explain the product quickly and start the flow.

Desktop layout:

- header with logo and minimal navigation;
- split hero with text on the left and one appetizing food image on the right;
- small row explaining the flow with simple icons;
- quiet trust note below the primary action.

Copy:

- Eyebrow: `Розумний план харчування`
- Heading: `Що приготувати сьогодні?`
- Supporting text: `Cooksi підбере страви під ваш бюджет, техніку й обмеження та покаже потрібні товари.`
- Primary button: `Підібрати страви`
- Secondary button: `Переглянути останні плани`
- Trust note: `Ціни й наявність перевіряються перед формуванням кошика.`

On mobile, place the food image below the copy. Keep the primary button full width.

### Screen 2: Store selection

Purpose: choose the catalog context without forcing the user to save an exact address.

Page title: `Де будемо купувати продукти?`

Elements:

- four-step progress indicator, step 1 active;
- segmented control: `Знайти поруч` / `Обрати вручну`;
- address or district search labeled `Район або адреса`;
- helper text: `Точна адреса не зберігається за замовчуванням.`;
- search result cards with store name, district, distance if known, and fulfillment type;
- provider status badge;
- selected store summary;
- back and continue actions.

Selected example:

- `Сільпо, вул. Велика Васильківська`
- `Самовивіз`
- `Каталог доступний`

Create loading, no-results, provider-unavailable, and demo-catalog fallback variants.

### Screen 3: Kitchen and budget

Purpose: collect the practical cooking limits.

Page title: `Ваші умови на сьогодні`

Elements:

- progress step 2 active;
- appliance selection grid;
- budget input labeled `Бюджет` with value `250 грн`;
- budget period selector labeled `Бюджет на` with `один прийом їжі` selected and `день` as another option;
- servings stepper labeled `Кількість порцій` with value `2`;
- cooking time segmented options: `15 хв`, `30 хв`, `45 хв`, `До 1 години`;
- right-side summary card on desktop;
- continue action `Далі: ціль та обмеження`.

Show inline validation for no appliance selected, invalid budget, and missing serving count.

### Screen 4: Goal and restrictions

Purpose: collect nutrition direction and safety constraints.

Page title: `Ціль та харчові обмеження`

Elements:

- progress step 3 active;
- profile mode cards: `Швидкий demo-профіль` and `Власні параметри`;
- demo profile summary: `25 років, 180 см, 73 кг, помірна активність`;
- clear note: `Demo-профіль допомагає оцінити розмір порції та не є універсальною рекомендацією.`;
- nutrition goal control: `Схуднення`, `Підтримання`, `Набір маси`;
- meal priority chips: `Більше білка`, `Економія`, `Збалансовано`;
- allergen cards including `Арахіс`;
- exclusions tag field with example `Гриби`;
- optional free-text field labeled `Додаткове побажання` with a 280-character counter;
- continue action `Перевірити налаштування`.

When `Власні параметри` is selected, reveal age, sex, height, weight, activity, and optional daily calorie target as a clear progressive section rather than a large intimidating form.

### Screen 5: Review before planning

Purpose: let the user verify inputs before starting an AI-assisted plan.

Page title: `Перевірте налаштування`

Show four summary cards:

- store;
- kitchen and time;
- budget and servings;
- goal and restrictions.

Each card has a visible `Змінити` action. Highlight the peanut restriction in a safe but calm way.

Add a compact explanation:

`Cooksi створить 2–3 варіанти, перевірить техніку та обмеження, знайде товари й перерахує фактичну вартість упаковок.`

Primary button: `Створити план`

Secondary button: `Назад`

### Screen 6: Planning progress

Purpose: make a wait of up to 20 seconds understandable without exposing technical chain-of-thought or secrets.

Page title: `Готуємо ваш план`

Show a warm food illustration and a vertical progress list:

1. `Підбираємо страви`
2. `Перевіряємо техніку й обмеження`
3. `Шукаємо доступні товари`
4. `Рахуємо упаковки та бюджет`

Use states `complete`, `active`, and `upcoming`. Add calm supporting copy: `Зазвичай це займає до 20 секунд.`

Include a provider fallback message variant:

`Каталог Сільпо тимчасово недоступний. Продовжуємо з demo-каталогом, щоб не втратити ваші налаштування.`

Do not show model names, prompts, tokens, internal reasoning, or raw technical logs.

### Screen 7: Meal plan results

Purpose: compare 2–3 valid options and choose one.

Page title: `Ваші варіанти вечері`

Top summary strip:

- `2 порції`
- `до 30 хв`
- `250 грн`
- `більше білка`
- provider status badge;
- last checked timestamp.

Show two prominent meal cards and a third optional card. Example recommended dish:

- `Куряче філе з гречкою та овочами`
- `25 хв`
- `Плита`
- `≈ 620 ккал на порцію`
- `42 г білка`
- `238,40 грн за покупки`
- `11,60 грн залишиться`

Add a source label next to nutrition: `Оцінка з даних товарів` or `Орієнтовне значення`.

Add controls above the cards:

- `Усі варіанти`
- `Найдешевші`
- `Більше білка`

Do not turn this into a dense dashboard. Keep comparison easy and visual.

### Screen 8: Dish and products

Purpose: explain the recipe, package math, nutrition, and substitutions before any cart action.

Desktop layout:

- dish overview and cooking instructions on the left;
- sticky basket summary on the right;
- product list below or in the main column.

Sections:

- hero image and dish title;
- why this dish fits;
- time and appliances;
- serving control with `Порція замала` and `Порція завелика` actions;
- ingredients;
- numbered cooking steps;
- nutrition summary with source labels;
- product rows;
- package leftovers;
- budget summary;
- allergen reminder.

Basket summary copy:

- `Товари: 238,40 грн`
- `Бюджет: 250,00 грн`
- `Залишок: 11,60 грн`
- Primary button: `Переглянути кошик`

Do not show `Додати до кошика` as an immediate one-click action on this screen.

### Screen 9: Product replacement

Purpose: compare an unavailable or expensive product with alternatives.

Use a desktop side panel and a mobile bottom sheet.

Title: `Оберіть заміну`

Show:

- original product;
- reason for replacement: unavailable or cheaper option available;
- up to three alternatives;
- price difference;
- package size;
- availability;
- relevant nutrition difference if known;
- one selected alternative;
- button `Застосувати заміну`.

Mark unknown nutrition as `Немає даних`, never as zero.

### Screen 10: Cart review and confirmation

Purpose: require explicit consent before an external cart write.

Page title: `Перевірте кошик`

Show:

- selected store;
- final product list;
- quantities and line totals;
- final total;
- changed or substituted items;
- provider status;
- allergen reminder;
- explanatory callout: `Після підтвердження Cooksi додасть ці товари до зовнішнього кошика.`

Controls:

- checkbox: `Я перевірив товари, кількість і обмеження`;
- primary button: `Підтвердити й додати до кошика`;
- secondary button: `Повернутися до плану`.

Keep the primary button disabled until the checkbox is selected. Make the external action visually explicit without using alarming red styling.

### Screen 11: Success

Purpose: confirm the actual result after the cart is read again.

Page title: `Товари додано до кошика`

Show:

- success illustration;
- actual cart total;
- number of added items;
- any validation message returned after cart refresh;
- primary button `Відкрити кошик`;
- secondary button `Зберегти план`;
- tertiary link `Створити новий план`.

Also design a partial-success version where one item could not be added. Explain the issue and provide a clear recovery action.

## Settings and history screens

These screens are secondary for the first one-week prototype. Create them only after the main flow is coherent.

### Settings

Include:

- default appliances;
- default budget;
- default servings and cooking time;
- profile mode and nutrition goal;
- allergens and exclusions;
- privacy explanation;
- save confirmation.

### Previous plans

Use a simple list or two-column card layout with:

- date;
- dish title;
- total price;
- provider source;
- status;
- `Відкрити план` action.

## Required system states

Create reusable variants for:

- initial;
- hover;
- keyboard focus;
- selected;
- disabled;
- loading;
- success;
- empty;
- validation error;
- provider unavailable;
- expired catalog session;
- over budget;
- product unavailable;
- unknown nutrition;
- blocked allergen risk;
- partial result.

State copy examples:

- Empty store results: `Не знайшли магазинів за цим запитом. Спробуйте вказати район або обрати магазин вручну.`
- Provider unavailable: `Каталог тимчасово недоступний. Можна продовжити з demo-даними.`
- Over budget: `Поточний кошик перевищує бюджет на 34,20 грн.`
- Unknown nutrition: `Для цього товару немає перевірених даних про поживність.`
- Allergen block: `Не вдалося надійно перевірити склад. Цей варіант не можна додати до кошика.`
- Session expired: `Сесію каталогу завершено. Підключіться знову або продовжте з demo-каталогом.`

## Responsive behavior

- Build both desktop and mobile versions of screens 1–10.
- Keep the same information order across breakpoints.
- Stack multi-column forms into one column on mobile.
- Convert desktop side panels into bottom sheets on mobile.
- Make result cards horizontally stacked only when readability remains strong. Otherwise use one card per row.
- Keep totals and the main action visible near the end of the mobile flow.
- Avoid horizontal scrolling except for compact filter chips.
- Do not hide important source labels, warnings, or confirmation text on mobile.

## Accessibility requirements

- Meet WCAG AA color contrast for text and interactive elements.
- Use visible keyboard focus rings in dark mint.
- Provide persistent labels for all fields.
- Do not communicate status with color alone.
- Use semantic heading order.
- Support keyboard navigation for cards, steppers, dropdowns, sheets, and modals.
- Keep error messages next to the corresponding field and summarize form errors at the top when necessary.
- Respect reduced-motion settings.
- Avoid auto-advancing onboarding steps.
- Use clear language and avoid medical claims.

## Interaction and motion

Use subtle motion only:

- 150–200 ms transitions for hover and selection;
- gentle progress-state changes;
- short bottom-sheet and modal transitions;
- no parallax;
- no looping decorative animation;
- no celebratory animation that obscures confirmation details.

## Content and data rules

- Prices must look exact and use Ukrainian currency formatting, for example `238,40 грн`.
- Nutrition must always show its source: product data, reference estimate, or unavailable.
- Unknown values must show `Немає даних`, not `0`.
- The cart total must reflect real package quantities, not only recipe grams.
- Show leftovers when the purchased package exceeds the recipe amount.
- Make demo profile status visible.
- Never present nutrition values as medical advice.
- Never expose tokens, model prompts, or exact-address history.
- Never make an external cart write without the explicit confirmation screen.

## Visual anti-patterns to avoid

Do not use:

- neon green;
- dark black backgrounds;
- glassmorphism;
- excessive gradients;
- dashboard-style metric overload;
- tiny gray text;
- sharp rectangular cards;
- playful cartoon food mascots as the main visual identity;
- fake medical authority;
- supermarket branding that implies an official partnership;
- icon-only actions for safety-critical choices;
- large amounts of decorative food imagery competing with the form.

## Stitch generation requirements

Generate:

1. A unified responsive design system page showing colors, typography, spacing, buttons, inputs, option cards, badges, meal cards, product rows, callouts, and modal or sheet styles.
2. Desktop designs for screens 1–11 at 1440 px width.
3. Mobile designs for screens 1–10 at 390 px width.
4. Key state variants for loading, empty, validation error, provider fallback, over-budget, allergen block, and partial cart success.
5. A clickable prototype path through the primary demo scenario.

Prioritize consistency and implementation realism. Every generated screen must reuse the same tokens and components.

The first presentation-ready prototype must make this path easy to demonstrate:

`Welcome → Store → Kitchen → Goals → Review → Progress → Results → Dish → Cart confirmation → Success`

## Handoff package for frontend implementation

When the design is approved, export and preserve:

- editable Figma version if available;
- Stitch-generated HTML and CSS or the complete code export if available;
- one full-resolution PNG per desktop and mobile screen;
- design-system screen;
- this design brief or Stitch's generated `design.md`;
- any generated image assets in their original resolution;
- a short note listing the final font names and any palette changes.

Use clear filenames such as:

```text
01-welcome-desktop.png
01-welcome-mobile.png
02-store-desktop.png
02-store-mobile.png
03-kitchen-desktop.png
03-kitchen-mobile.png
07-results-desktop.png
07-results-mobile.png
10-cart-confirmation-desktop.png
10-cart-confirmation-mobile.png
design-system.png
```

Do not treat generated frontend code as production-ready. It is a visual and structural reference for the React and TypeScript implementation.
