# Smart QC — decisions Karim has made

Every change must be checked against this list before it goes live. If a change
would undo one of these, stop and ask. When Karim decides something new, add it
here in the same commit as the change.

## Login
- One box only: «اختر الحساب» listing every name in Accounts, then the password,
  then «دخول».
- No department box, no «اختر نوع الحساب الأول», no remember-me.
- The login screen must let someone new type an email that is not on this device.

## Titles
- The title is free text exactly as typed in «المسمى»: مدير الجودة / مشرف الجودة /
  مفتش جودة / رئيس قسم / عامل.
- The account card heading is that title.
- «يدير التطبيق» is a permission. It is never printed as a title and never used
  as a card heading.
- Never label any account «مدير التطبيق». There is no title «مدير الحساب» or
  «مدير الحسابات».
- The first account on a fresh device looks like an ordinary account with the
  title the person typed; the ability to open الحسابات and add people is a
  permission that is on, and it is not announced anywhere on screen.

## Accounts page
- «إضافة حساب» is the first card. Then تخطيط النماذج، ترتيب القائمة اللي تحت،
  خانات الحسابات، the people list، بيانات تجريبية.
- «إضافة خانة» exists in exactly one place: «ترتيب القائمة اللي تحت», manager only.
  It is not in the bottom bar and not on the home grid.
- Custom account fields (خانات الحسابات): the manager types a name and a type,
  and the field appears on every account card, filled per person.
- Change password lives inside the person's own card, next to «تعديل الصلاحيات»,
  and nowhere else. It is not in the sidebar, not under his name outside the
  accounts page, and not on the home page. (Karim, 18 December 2026, 16:54:
  «شيل كلمة تغيير السر دي من بره خالص».)
- The card is row by row, the save button is filled blue with white text, inputs
  are white with black text, and numbers are visible, never masked.

## Permissions and data
- A permission that is off removes the feature completely: no tile, no bar entry,
  nothing summonable. This includes «المساعد الذكي».
- Records are shared: one team log for فحص، NCR، رد وارجتاع، شكاوى، تدقيق، معايرة.
  Every account reads it; the permission decides what each account sees.
- A «مشرف الجودة» account starts with «بياناته بس» and sees only his own records
  until the manager widens the scope from the account card. Do not change that
  default.
- Offline saving works for every account, and a save made offline lands in the
  shared log when the connection returns.

## Layout
- In a browser, at any width, the page is the computer page: the full wide
  sidebar and the content beside it, exactly as on a computer. No icon rail, no
  folding, no phone adaptation in the browser at all. If that is wider than a
  phone screen, it is wider, and he will zoom. (Karim, 18 December 2026.)
- The installed app keeps the phone layout. It is the only place with the phone
  layout.
- Do not add a layout switch.
- Phone pages have side padding; nothing runs into the screen edges.
- Nothing floats over form controls.

## Navigation
- Every section is listed one after another, with no «المزيد» and nothing folded
  away: the sidebar lists them all down the side, and the bottom bar in the
  installed app lists them all in order and scrolls sideways when they do not
  fit. (Karim, 18 December 2026, 16:48: «شيلي كلمة المزيد وسيب كله ورا بعضه».)
  This replaces the earlier five-slots-plus-«المزيد» arrangement.

## Home page
- The first page is about today, not a second menu: today's numbers, the same
  numbers department by department, the last few inspections saved, and a
  «فحص جديد» button that opens the inspection form. Moving around stays in the
  sidebar (and the bottom bar in the app); the page never repeats it.
  (Karim approved these fixes on 27 December 2026.)
- Until the account's copy has come down, the page says «بيجيب بياناتك…» and
  nothing else: no zeros and no «مفيش فحوصات» before the records arrive.
- The word «السيرفر» never appears on a screen an inspector sees. The notice
  when the records cannot be reached says «مش قادر أجيب سجلاتك دلوقتي».

## Refreshing and updates
- The address carries the page he is on (`#/ncr`, `#/records`): a refresh, a
  reopened tab, or a link he sends someone lands on that same page, never back
  on الرئيسية. (Karim, 27 December 2026: refreshing threw him back to the home
  page every time.)
- A plain refresh opens the build that is on the site. The saved copy is named
  after the build number and an older one is thrown away, so nobody has to
  visit `/reset/` after an update. (Karim, 27 December 2026: a refresh kept
  showing the old layout.)

## Never
- No passwords through chat.
- No uploads or posts to Karim's own accounts without asking first.
- No social or Google sign-in on a third-party site as him.
