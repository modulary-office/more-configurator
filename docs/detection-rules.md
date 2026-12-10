# Reading a floor plan: the owner's rules

How furniture in an architect's drawing maps to our products. These come from the owner's experience
and are applied after the shapes are found (desk, chair, cabinet, partition, wall).

## Chairs: the role comes from where the chair stands
- A desk with one chair on one side and two chairs facing it on the other side:
  the single chair is the **work chair**, the two facing it are **guest chairs** (almost always).
- A desk with a return (L-shaped desk) with a chair at it: that chair is always the **work chair**.
- Chairs around a meeting table: **meeting chairs** (similar to work chairs), all around the table.
- Chairs in a dining room or kitchen area: **plastic chairs**.

## Desks
- Every private room's desk has a return, on the right or the left; the side is read from the drawing.
- Desks and legs are usually all white (project-specific, confirm per project).

## Cabinets
- A box with an X is a cabinet. Low by default.
- A tall cabinet is marked with its height: H210, H270 and so on.

## Partitions
- In open space, red or blue lines are partitions, 150 cm high unless stated otherwise.
- Lower half melamine up to desk height, fabric above, white aluminium frame (Laline example).

## Walls
- Doors are openings in the wall. The facade is windows.
- Meeting rooms: aluminium profile frame with glass; room fronts are glass (to be refined).

## Reading from the PDF's own lines (v1.49.0)
- A desk is a closed rectangle at a standard size (120–200 × 60–90 cm, ±1.5 cm). Close to standard (±4 cm) → "דורש בדיקה".
- A meeting table: 200–620 × 85–160 cm.
- A return: 60–160 × 38–50 cm, at one end of a desk, at a right angle, reaching beyond its depth. It joins that desk as one item (layout single, ret right/left, rw). Touching two desks → assigned to the nearest, desk marked "דורש בדיקה".
- A cabinet only when its two diagonals run corner to corner of the same box. Shallower than 35 cm → "דורש בדיקה" (fire cabinet, niche). A box that looks like an X in the picture but not in the lines → "דורש בדיקה".
- Chairs are read from the drawn arcs on each long side, grouped; one chair facing two: the single one is the work chair, the two are guest chairs. No chair drawn → "דורש בדיקה".
- Meeting chairs: one where each drawn chair stands.
- Reference tags (circle cut by a horizontal line) and what is written in them are ignored. Toilets and sanitary fixtures never form a box with its own diagonals, so they are not cabinets.
- A sheet with several floors: each floor's bounds are kept; the title block and legend are outside them.
- Review: per-type counts, ✓ sure / ? needs a look / ✕ rejected as signs, filter to the doubtful ones, place only the sure ones or everything.

## Open space: frameless partitions (owner's rule, v1.49.1)
- In an open space, the thin double lines around desks (even when not coloured) are frameless partitions (מחיצות פריימלס, no aluminium frame). Example: SHARON plan, 7 cm panels.
- A panel is 2.8–9 cm thick, 45–400 cm long, drawn as a thin box or two parallel lines, and touches a desk.
- It either runs along desks (back panel, divider between desks side by side), or closes the ends of one desk or a row of desks (side panel, no longer than their depths together + 75 cm, starting at their edge line).
- Never on the sitter's side of a desk, never through a desk. A room's glass wall that runs past the desk on both sides is not a panel.
- Longer than the desks it serves by 60 cm or more → "דורש בדיקה" (maybe a glass wall).

## Open space: a desk with screens is one frameless partition in a ח shape (owner's rule, v1.49.2)
- Shown by the owner on the SHARON plan: the desk and its separate panels were replaced by one item, "מחיצה פריימלס", shape ח (U), 1 module, depth 120, height 120, worktop built in, open towards the chair.
- When a desk has frameless screens touching it (along it on the side away from the chair, or closing one of its ends), it becomes that one item: width = the desk's length, side depth = the side screen's length in the drawing (120 when none is drawn; a screen across a row of desks does not set it), worktop depth = the desk's depth, height 120.
- The desk and its screens are not added separately. The work chair stays, at the open side.

## Guest chairs and changing many items at once (owner's rules, v1.50.0)
- A guest chair is never a work chair: it stands on legs, no castors. Product "כיסא אורח" (guest-chair), two models from the owner's examples: upholstered on 4 splayed legs (cognac / petrol), or a round fabric tub on a 4-arm base with glides. Guest chairs found in a drawing are placed as this product.
- After changing one item (from the configurator or the list), the planner asks whether to apply the same change to every other item of that product. Only the changed settings are copied.

## Owner's rules of 5 Dec 2026, evening (v1.51.0), with the MODULARY plan-reading guide
- Screens are never assumed. When thin double lines touch desks and the drawing does not say what they are, the planner asks first: no partitions / frameless partitions (each such desk becomes a ח booth) / aluminium partitions (a thin partition on each line). Only a partition that is clear or written in the drawing is taken as given.
- Two desks back to back along their long edge are one shared workstation (bench-desk, layout pair), unless there is a divider between them, which is then a partition (by the answer above).
- Chairs, always: two chairs on one side of a desk and one on the other: the two are guest chairs and the single one is the work chair. Never the reverse. A chair's two arms are one chair.
- Cabinets: a box with an X (the "arrows" the owner mentions are the X).
- From the guide: the outline of the worktop first, what is drawn inside it is not furniture; a desk and its return are one station; legend, tags and room names of the project come first; when shape and place allow several readings, mark "לבדיקה" and say what would settle it.

## Chairs are an option (owner's rule, v1.52.0)
- MODULARY sells the desks, not yet the chairs: automatic detection places desks, returns, shared stations, meeting tables, cabinets and partitions, and no chairs (work or guest). The chairs drawn still decide which way each desk faces.
- The review bar has "+ הוספת כיסאות" to add the chairs the drawing shows. The focus is on desks and returns being exact.
- Also: nothing in the sheet's title block is furniture; a box full of writing is not a table; a labelled box (a printer) is not a chair.

## Returns by any box at the desk's end; legs with pictures (owner's rules, v1.53.0)
- Any box standing at the end of a desk, at a right angle and reaching beyond its depth, is the desk's return, whatever is written in it (e.g. "מדפסת"). Size 50–160 × 35–65 cm.
- An L-shaped desk faces the side its return reaches out to (the worker sits in the inner corner). This decides the desk's direction before any chair count. Checked on three plans by eye.
- The planner's edit screen shows the leg models with their pictures above the configurator, as on the site's desk page.
- Plans are examples for learning rules; no rule may know a particular plan.

## Partitions by colour, returns without a box (v1.54.0)
- The partition question now offers: none / "the partitions are marked in colour" (an aluminium partition on every coloured line that stands by a desk, red, blue or other; none in rooms without such a line) / frameless booths / aluminium on the thin double lines. Thin double lines are never used unless chosen.
- Coloured lines are matched by the direction of their ink, so thin outlined bars count too.
- A return drawn without its own box (one line leaving the desk's long edge at a right angle, 35–65 cm in from its end, 50–160 cm long) is taken as the return and the desk is marked "דורש בדיקה".

## 1.55.0

- מחיצה צבעונית שמצוירת כמסגרת אחת עם פינות (צורת ר, ח או מסגרת סביב קבוצת שולחנות) מפורקת לצלעות ישרות, וכל צלע היא מחיצה.
- צלע צבעונית שנפגשת בקצה שלה עם מחיצה שכבר זוהתה שייכת לאותו רצף, גם אם אין שולחן צמוד אליה.
- קו שחור שחוצה פס צבעוני לא מפצל אותו: חלקים על אותו קו עם רווח של פחות מ-20 ס"מ הם מחיצה אחת.

## 1.55.1

- קו צבעוני שצמוד לארון ולא לשולחן הוא גם מחיצה, אבל מסומן "דורש בדיקה". קו שעובר דרך הארון עצמו לא נלקח.
- העלאת שרטוט חדש מתחילה נקי: הפריטים של השרטוט הקודם יורדים, נשמרים בצד, ואפשר להחזיר אותם בלחיצה.

## 1.56.0

- שולחן עם שלוחה מוצב כך שהפלטה הראשית שלו יושבת בדיוק על המלבן שבשרטוט, והשלוחה ממשיכה ממנה. קודם אמצע הצורה כולה (שולחן ושלוחה) הוצב על אמצע השולחן, ולכן השולחן זז חצי אורך שלוחה.
- הוספה, הסרה או שינוי אורך של שלוחה כבר לא מזיזים את השולחן עצמו.

## 1.56.1

- תיבה שה-X שלה ממולא בצבע מלא (שני משולשים מלאים, שחורים או צבעוניים) היא סימון של פיר, תעלה או ארון כיבוי, ולא ארון. ה-X של ארון הוא שני קווים דקים. תיבה כזו לא מוצעת בכלל.

## 1.56.2

- תיבה בלי כיסא ובלי שלוחה שסגורה בקירות משלושה צדדים או יותר היא נישה (ארון חשמל, פיר, מחסן) ולא שולחן. היא לא מוצעת בכלל.

## 1.57.0

- שולחן ארוך (במידות של שולחן ישיבות) שמצויר לידו כיסא אחד בלבד, בצד אחד, הוא דלפק קבלה ולא שולחן ישיבות. הפקיד יושב בצד של הכיסא, והחזית פונה לצד השני. בעומק של יותר ממטר הוא מסומן "דורש בדיקה".
- דלפק קבלה נוסף לרשימת הפריטים שאפשר להוסיף ידנית.
- עדיין לא: דלפק בצורת ר או באלכסון, וקריאת המילה "קבלה" (בחלק מהשרטוטים הכיתוב מצויר כקווים ולא כטקסט).

## 1.58.0

- שלוחה שנכנסת אל מתחת לשולחן (המלבן שלה חופף את השולחן ב-12 ס"מ ומעלה, או שהקו שלה ממשיך לתוך השולחן) היא שלוחה רוכבת: הפריט הוא שולחן מנהל, במידות שבשרטוט, ואורך השלוחה נמדד מהקצה הרחוק של השולחן.
- כשבשרטוט מצוירים כיסאות ליד רוב השולחנות, שולחן בלי אף כיסא ובלי שלוחה לא מוצע בכלל, וגם לא שולחן ישיבות בלי כיסאות. בספק, לא שמים. בשרטוט שאין בו כיסאות בכלל הם נשארים עם "דורש בדיקה".
- תיבה שסגורה משלושה צדדים בקירות עבים ומלאים (20 ס"מ ומעלה) נמצאת בגרעין הבניין, בחדר מדרגות או בממ"ד: לא מוצע שם כלום, גם אם נראה לידה משהו שדומה לכיסא.
- פריטים של תכנון שמור לא ממשיכים להיטען אחרי שהתחיל שרטוט חדש או תכנון חדש. מספר הגרסה מוצג ליד הכותרת.

## 1.59.0

- תיבה שיש בתוכה תגית פריט ממוסגרת (למשל FC-1) ולידה מצוירות דלתות נפתחות (קווים מקווקווים בצורת V מצד אחד) היא ארון נמוך. החזית בצד של הדלתות. בלי תגית, התיבה לא מוצעת.
- קווקוו של קיר (כולו נוטה לכיוון אחד) ומסך על שולחן (כמה קווים ארוכים) אינם פתיחת דלתות.
- שולחן ארוך בעומק של יותר ממטר עם כיסא אחד בלבד אינו דלפק ואינו שולחן ישיבות: לא מוצע.

## 1.60.0 (קירות)

- קיר הוא מה שדלת עומדת בו. חלק "קיר" שאין לידו כנף דלת נפתחת (קשת של רבע עיגול, 55 עד 125 ס"מ) הוא רהיט או סימון, ולא נבנה.
- כשהקירות בשרטוט ממולאים (מילוי אפור, או אלפי קווים אפורים צפופים) והמילוי מסביר 70% ומעלה מהדלתות, רק המילוי הוא קיר. הקווים השחורים העבים (רהיטים, כיסאות, תגיות) לא נלקחים.
- מילוי אפור בהיר (200 ומעלה) הוא גוון של רהיט ולא קיר.
- הקירות בתלת מימד שקופים, בכל גובה. לרצפות יש גימור מבריק שתופס אור.

## 1.61.0 (מנוע)

- פריט חדש: שולחן עגול (round-table), קוטר 60 עד 160 ס"מ, על רגל אחת באמצע. שני דגמי רגל: פיצה (בסיס עגול שטוח ועמוד) ומדורה (מוטות מצטלבים). בלי מחירים.

## 1.62.0

- קנה המידה נקרא קודם כל ממספרי המידה שבשרטוט: מספר שכתוב ליד קו באורך מתאים נותן יחס, והיחס התקני שרוב המספרים מסכימים עליו נבחר (למשל 1:80). רק אם אין מספיק מספרים, לפי מידות השולחנות.
- צלע של שולחן שמוסתרת באמצע (כיסא מצויר מעליה) היא עדיין צלע אחת: שני חלקים על אותו קו, שכל אחד מגיע לפינה, עם רווח של עד 45%.
- שולחנות שעומדים זה מול זה: בשאלת המחיצות יש אפשרות "מחיצות אקוסטיות על השולחן", ואז כל זוג מקבל מחיצה בגובה 40 ס"מ.
- מנוע: לעמדות עבודה משותפות (זוג או בנץ') נוספה מחיצה אקוסטית על השולחן: חומר אקוסטי על MDF, גובה 40, פינות מעוגלות, על מחזיקי מחיצה, בגוון ממניפת הבדים.
- ארון שנמצא בתמונה לא יורד בגלל "שולחן" שאין לידו כיסא.

## 1.63.0

### מראה הבית (ברירת מחדל)
- כל פריט חדש שמוצב על השרטוט נפתח בשחור ובאלון מבוקע: שולחן עובד עם רגל רוז שחורה, פלטה אלון מבוקע ושלוחה רתומה שחורה עם פלטה אלון מבוקע. שולחן מנהל עם רגל ברצלונה שחורה ושלוחה רוכבת שחורה עם קסקט אלון מבוקע. שולחן ישיבות ושולחן עגול (רגל פיצה) עם רגל שחורה ופלטה אלון מבוקע. ארונות בגוף ובחזית שחורים עם קסקט עליון באלון מבוקע.
- זו ברירת מחדל בלבד. כל בחירה אחרת של המשתמש נשמרת.
- נוספו אפשרויות: פלטה עליונה לשלוחה (rtop), קסקט עליון לארון נמוך ולארגז מגירות (capOn, capdec).

### קירות: רק קירות חוץ וקירות שדלת עומדת בהם
- מהקווים העבים נשארים רק קטעים ישרים של 2.2 מ' ומעלה (אין רהיט באורך כזה), ועוד קטעים ישרים של 40 ס"מ ומעלה שצמודים לדלת (המשקופים). קו מעוגל ליד דלת (שולחן עגול, כיסא) נופל.
- לקיר יש עובי: קו בודד דק, גם אם הוא ארוך (קו מידה, ציר, קו של טבלה), אינו קיר.
- מה שנמצא על רהיט שכבר זוהה (שולחן, שלוחה, ארון) אינו קיר.
- מילוי אפור קצר מ-1.2 מ' (כיסא מלא, עציץ, סימון) אינו קיר.
- קיר שמולא בשחור מלא נחשב כמו קו עבה.
- דלת היא קשת בודדת או זוג. שלוש קשתות ויותר בטווח 1.3 מ' הן כיסאות סביב שולחן ולא דלתות.
- כשיש ספק, לא שמים קיר.

## 1.64.0

### קבוצת שולחנות פנים אל פנים אינה שולחן ישיבות
- מלבן בגודל של שולחן ישיבות שממולא בקופסאות בגודל שולחן עבודה (שתיים ומעלה, 75% מהשטח), או שקווים חוצים אותו מקצה לקצה לתאים בגודל שולחן עבודה: המלבן הגדול יורד, והתאים הם השולחנות.
- שולחנות כאלה שעומדים זה מול זה הם עמדה משותפת, והמחיצה שעל השולחן (40 ס"מ) מוצעת בשאלת המחיצות.

### טבלה מסורגלת בכל מקום בגיליון אינה ריהוט (גורף)
- בלוק הכותרת (קנה מידה, שם הבניין, תאריך, גיליון), מקרא או טבלת דלתות: שש קופסאות ומעלה שעומדות צמודות זו לזו גם בשורות וגם בעמודות, בגדלים שונים, וממלאות את המלבן המשותף שלהן.
- נבדקות רק הקופסאות הפנימיות ביותר: בתא של טבלה אין קופסה אחרת, ובשולחן יש תג או ארגז מגירות.
- אם רוב התאים בגודל שולחן עבודה, זו קבוצת שולחנות ולא טבלה.
- שורה אחת של קופסאות (חלונות בחזית, שורת ארונות) אינה טבלה.
- שום פריט לא מוצב בתוך טבלה כזו.

## 1.65.0

### רצועת הכותרת של הגיליון (גורף)
- מסגרת הגיליון מצוירת בקווים לכל אורכו. קו נוסף באותו אורך בדיוק, קרוב לאחת מצלעות המסגרת (עד 18% מהגובה או הרוחב), סוגר את רצועת הכותרת: פרטי האדריכל, קנה מידה, שם הבניין, תאריך, גיליון. שום פריט לא מוצב בה.

### ריהוט רק בתוכנית שמצוירים בה כיסאות (גורף)
- בגיליון אחד יכולות להיות כמה תוכניות (ריצוף, תקרה, מקרא). כיסא מצויר בקשתות של 12–60 ס"מ. קשת של דלת גדולה יותר, אות שמצוירת כקו מתאר קטנה יותר, ודוגמת ריצוף ישרה.
- פריט נשאר רק אם יש לפחות שש קשתות כאלה בטווח 8 מ' ממנו, או אם הוא מחובר לפריט כזה בשרשרת של פריטים במרחק עד 4 מ'.
- הכלל פועל רק כשיש בשרטוט 12 קשתות כיסא ומעלה. שרטוט בלי כיסאות לא מסונן.

### קבוצת שולחנות פנים אל פנים, גם כששתי קבוצות נסגרו למלבן אחד
- מלבן בגודל שולחן ישיבות שקווים חוצים אותו לתאים: התאים בגודל שולחן עבודה (שניים ומעלה) הם השולחנות. תא רחב ביניהם הוא המרווח בין שתי קבוצות ולא שולחן.
- מלבן כזה שיש בתוכו שתי קופסאות נפרדות בגודל שולחן עבודה יורד.
- עומק 65 ס"מ נוסף לעומקי השולחן המוכרים.

### טבלה מסורגלת
- הוחמר: שמונה תאים ומעלה ושלוש שורות ומעלה. שורת ארונות עם פס מעליה אינה טבלה.

## 1.66.0 (מדרגות ורמפות, מהלימוד של 6.12)

- מדרגות הן "מסרק": ארבעה קווים מקבילים ומעלה באותו אורך (80 עד 300 ס"מ), במרווח קבוע של 24 עד 34 ס"מ, שהקצוות שלהם על אותם שני קווים. קו שמצויר פעמיים (אף ורום במרחק של כמה ס"מ, או קופסאות צמודות) נספר פעם אחת. כך מציירים מדרגות ב-AutoCAD, Revit, ArchiCAD וביד.
- המדרגות מאושרות כשיש אחד מאלה: קו הליכה שחוצה שלוש מדרגות ומעלה ובקצה שלו ראש חץ או נקודה; קו שבירה אלכסוני (או זיגזג) שחוצה את המדרגות; כיתוב UP, DN, עולה או יורד.
- על מדרגות מאושרות ועל הפודסט שלהן (קופסה שצמודה למדרגה הראשונה או האחרונה, עד 3 מ' עומק) לא מוצע כלום. מסרק של חמישה קווים ומעלה בלי אישור: מה שעליו מסומן "דורש בדיקה".
- מסרק של יותר מ-24 קווים, או כזה שחוצים אותו לאורכו שלושה קווים ומעלה, הוא ריצוף ולא מדרגות.
- קשתות בתוך מדרגות מאושרות (קו הליכה מעוגל, סימן שבירה מעוגל) לא נספרות ככיסאות ולא כדלתות.
- רמפה: קופסה בגודל של שולחן ישיבות, בלי כיסאות, עם חץ לאורכה או עם שיפוע כתוב בתוכה (2% עד 12%, או 1:8 עד 1:20). לא מוצעת.
- תיבה עם X בעומק של 65 עד 75 ס"מ מסומנת "דורש בדיקה" (אולי פיר, מעלית או פתח ברצפה). מ-80 ס"מ היא לא נלקחת כארון, כמו קודם.
- עדיין לא: מדרגות לולייניות (עיגול עם קווים מהמרכז), דרגנועים, ומדרגות שכל המדרגות שלהן מקווקוות.

## 1.67.0 (כיסאות שמצוירים בלי קשתות, כיסא שאינו ארון; מהלימוד של 7.12)

### כיסא שמצויר כקופסה
- בהרבה ספריות בלוקים, ב-Revit ברמת פירוט גסה וב-ArchiCAD בקנה מידה קטן, כיסא מצויר בלי אף קשת: קופסה כמעט ריבועית (38 עד 80 ס"מ, יחס צלעות עד 1.3) עם פס צר לאורך צלע אחת (המשענת, 3 עד 14 ס"מ), או לאורך שלוש צלעות (משענת ושתי ידיות). הפס יכול להיות קו בתוך הקופסה או קופסה דקה שצמודה אליה מבחוץ.
- קופסה כזו היא כיסא רק במקום שכיסא עומד בו: מול צלע ארוכה של שולחן עבודה או של שולחן ישיבות, עד 60 ס"מ ממנה, כשהמשענת בצד הרחוק מהשולחן.
- קופסה שנוגעת בשולחן או נכנסת מתחתיו (עד 25 ס"מ) נחשבת כיסא רק עם שלושה פסים. לארגז מגירות יש קו אחד, החזית, והוא פונה אל היושב.
- קופסה עם כיתוב בתוכה אינה כיסא. קופסה עם פס בשתי צלעות או בארבע אינה כיסא.
- כיסא כזה נספר בדיוק כמו כיסא שמצויר בקשתות: באיזה צד של השולחן יושבים, אחד מול שניים (עבודה ואורחים), כיסאות סביב שולחן ישיבות, "שולחן בלי כיסא לא מוצע", ו"ריהוט רק בתוכנית שמצוירים בה כיסאות".
- כיסא כזה אינו שלוחה, גם אם הוא עומד ליד קצה השולחן.

### כיסא אינו ארון
- תיבה קטנה וכמעט ריבועית עם X (צלע ארוכה עד 75 ס"מ, יחס צלעות מתחת ל-1.3) אינה ארון: זה כיסא שזרועות הבסיס שלו מצטלבות מתחת למושב, עמוד או סימון.
- ארון מצויר בקווים ישרים בלבד. תיבה עם X שיש בתוכה שלושה קווים מעוגלים ומעלה (פינות מעוגלות, משענת, ידיות) מסומנת "דורש בדיקה".
- מה שנראה כמו X בתמונה אבל לא בקווי השרטוט, ויש בו שני קווים מעוגלים ומעלה או שהוא עומד על כיסא שזוהה, לא מוצע בכלל.

### עדיין לא
- כיסא שמסובב בזווית חופשית ומצויר בקווים ישרים בלבד (הקופסה שלו לא מיושרת, ולכן לא נקראת כקופסה).
- כיסאות בקצה הקצר של שולחן ישיבות.
- כורסה עגולה מול שולחן עגול: שולחנות עגולים עדיין לא מזוהים אוטומטית, ולכן אין מה לתקן.
- בסיס כוכב כסימן לכיסא עבודה (שובר שוויון): נדחה עד שייבדק על שרטוטים אמיתיים.

## 1.78.0 (מחיצת חדר או מחיצת שולחן, וגובה כתוב; מהלימוד של 8.12)

### קו שדלת עומדת בו הוא מחיצת חדר, לא מחיצה של שולחן
- דלת היא קשת בודדת או זוג, 55 עד 125 ס"מ (כמו בכלל הקירות). רבע העיגול שלה יושב עם צלע אחת על הקיר שהיא עומדת בו.
- קו כפול דק (2.8 עד 9 ס"מ) שנוגע בשולחן, ובהמשך שלו, עד 25 ס"מ מהקצה, עומדת דלת: הקו נקטע בפתח, ולכן זו מחיצת חדר עד התקרה (חזית זכוכית או קיר דק). הוא לא מוצע כמחיצה של שולחן, והשולחן שלידו לא הופך לעמדה במחיצה פריימלס.
- קטעים שממשיכים על אותו קו (נחתכו בעמודון או בקו חוצה, רווח של פחות מ-30 ס"מ) הם אותה מחיצת חדר, ויורדים יחד איתה.
- דלת שנפתחת אל הקו (הקשת לצד הקו, ולא בהמשכו): לא ברור. המחיצה נשארת ומסומנת "דורש בדיקה".
- בקווים צבעוניים ("המחיצות מסומנות בצבע"): קו צבעוני שדלת עומדת בו או נפתחת אליו נשאר, אבל מסומן "דורש בדיקה" עם ההסבר. המשתמש אמר שהצבע הוא מחיצות, ולכן הקו לא יורד.

### גובה שכתוב ליד המחיצה
- כיתוב H=120, H 150, H:170, "גובה 150" (גם כשהעברית שמורה ב-PDF בסדר הפוך), בס"מ או במ"מ, במרחק של עד 60 ס"מ מהקו, שייך למחיצה הקרובה אליו.
- 90 עד 219 ס"מ: גובה המחיצה. במחיצה פריימלס הגובה נלקח כמו שהוא (60 עד 200). במחיצה דקה נלקח 120, 150 או 170 (סטייה עד 5 ס"מ); גובה אחר: המחיצה מסומנת "דורש בדיקה".
- 220 ומעלה, "עד התקרה", "גובה מלא" או FULL HEIGHT: מחיצת חדר. קו כפול דק יורד (עם ההמשך שלו), וקו צבעוני מסומן "דורש בדיקה".
- כיתוב שנמצא בתוך ארון או צמוד אליו (עד 10 ס"מ) שייך לארון (H210 הוא ארון גבוה). כיתוב בתוך שולחן שייך לשולחן. כיתוב שקרוב לארון יותר מאשר לקו לא נלקח.
- גובה מתחת ל-90 (גובה שולחן, H=75) ותגיות כמו CH-2 או FH אינם גובה של מחיצה.

### מה נשאר כמו שהיה
- עמדה במחיצה פריימלס בצורת ח נשארת בגובה 120 (הכלל של אופק), גם אם כתוב גובה אחר.
- תיבה ארוכה ודקה עם X (סימן של קיר שלד בחלק מהספריות) ממילא אינה ארון: ארון מתחיל בעומק 28 ס"מ.

### עדיין לא
- חזית זכוכית שמצוירת בקו יחיד (בלי קו כפול): היא לא נקראת כמחיצה ולא כקיר, ולכן גם לא נרשמת. מחיצות החדר שזוהו היום נשמרות ברשימה נפרדת (fronts) ולא מוצגות.
- עמודונים במרווח קבוע לאורך הקו כסימן לחזית זכוכית: אי אפשר להבדיל אותם מעמודי חיבור של עמדות בלי שרטוטים אמיתיים.
- זיהוי "תוכנית מחיצות" שלמה (מידה כתובה ליד כל קו צבעוני): צריך שרטוטים אמיתיים כדי לקבוע סף.
- תגית סוג מחיצה (A11 וכדומה) והמקרא שלה: לא נקראים.
- גובה שמצויר כקווים ולא כטקסט, וגובה שכתוב במטרים (1.20): לא נקראים.
- דלת הזזה ודלת שמצוירת בלי קשת: לא נחשבות דלת.

## Learned from the יעל תקשורת drawing (v1.79.0, owner's markup 9.12.2026)
- Desk lengths 90–200 cm (175 included). A desk shorter than 115 cm counts only as a cell of a workstation block (another desk facing it back to back).
- A box that holds two desk cells (two 90×65 back to back with the screen between) is the block's outline, not one desk.
- Workstation blocks: facing pairs standing end to end become benches of four (two pairs each), chairs on the outer sides.
- Frameless booths (when the designer chooses frameless): only for desks of an open space (facing another or in a row), one ח per desk, open towards its chair.
  Never for a desk with a return, a manager's desk, a desk longer than 185 cm or a desk alone in its room. A screen line by such a desk is the room's glass wall.
- 205–240 × 70–85 cm: a manager's desk, or a meeting table when chairs stand along both long sides (two and more each side). A desk that a meeting table butts onto (a T) is the manager's desk.
- "מנהל" written in or by a desk: manager's desk.
- A sink (a small box with a tap or drain drawn in it) inside a table: a kitchen island or bar. No table and no chairs are placed.
- Reception counter for several people: desks end to end, all chairs on one side, an outline line along their front (1–12 cm out) and a side panel line at one end that runs back past the clerks' edge. A closed box round lab benches, or a row facing a wall, is not a counter.
- Cross-hatched boxes (columns, drains in the facade) are structure, never cabinets. An X whose box is not closed (one side is a wall or a desk) is still a cabinet.
- A free circle 50–160 cm across is a round table; three chairs and more round it are plastic chairs.

## 1.80.0 (מבנה ומערכות אינם ריהוט: אלכסון אחד, קווקוו, מילת שירות; מהלימוד של 9.12)

### קופסה עם אלכסון אחד בלבד
- קופסה שעובר בה קו אחד מפינה לפינה, בלי האלכסון השני, היא סימון ולא רהיט: סבכת אוויר חוזר, שקע או פתח, תעלה, עמוד, ובחלק מהמשרדים ארון גבוה. X (שני אלכסונים) נשאר הסימן של ארון.
- קופסה כזו במידה של שולחן עבודה או של שולחן ישיבות: בלי כיסא ובלי שלוחה היא לא מוצעת. עם כיסא או שלוחה היא נשארת ומסומנת "דורש בדיקה".
- קופסה כזו בקצה של שולחן אינה השלוחה שלו.

### קופסה ממולאת בקווקוו
- מ-1.79.0 קופסה שיש בתוכה ארבעה קווים ומעלה בשיפוע של בערך 45 מעלות יורדת לגמרי (עמודים ומרזבים בחזית). הכלל הזה נשאר כמו שהוא.
- נוסף היום, לקווקוו בזווית אחרת (תלול או שטוח): שמונה קווים אלכסוניים ומעלה לאותו כיוון (או שתי וערב), שכל אחד מהם נמצא כולו בתוך הקופסה, אורכו 0.6 מעומק הקופסה ומעלה, והם פרוסים לאורך חמש שישיות ממנה.
- תיבת X ממולאת בקווקוו אינה ארון. קופסה כזו בקצה של שולחן אינה שלוחה. קופסה כזו במידת שולחן: בלי כיסא ובלי שלוחה לא מוצעת, ועם כיסא מסומנת "דורש בדיקה".
- לא נספרים: דוגמת ריצוף שעוברת מתחת לשולחן (הקצוות שלה מחוץ לקופסה), הקווים הקצרים של כיסא, כמה קווי "זכוכית" על שולחן, ושני האלכסונים של X.

### מילת שירות שכתובה בתוך הקופסה
- המילים: פיר, חשמל, תקשורת, כיבוי, הידרנט, מעלית, אוורור, מיזוג, עמוד, SHAFT, DUCT, RISER, VOID, OPEN TO BELOW, ELEC, FHC, FHR, HYDRANT, LIFT, ELEVATOR, COLUMN, LED. מילה שלמה בלבד ("פיר" ולא "פירוט", "חשמל" ולא "חשמלאי"), גם כשהעברית שמורה ב-PDF בסדר הפוך.
- תיבת X שהמילה כתובה בתוכה (עד 2 ס"מ ממנה) אינה ארון, גם X שמצויר בלי קופסה סגורה (1.79.0). קופסה במידת שולחן: בלי כיסא ובלי שלוחה לא מוצעת, ועם כיסא מסומנת "דורש בדיקה" עם הכיתוב שנמצא.
- כיתוב שעומד מחוץ לקופסה (על קו מוביל, או שם של חדר) לא משנה כלום. תגית פריט (FC-1) וגובה (H210) אינם מילות שירות.

### מה נשאר כמו שהיה
- שלוחה: "כל קופסה בקצה השולחן, מה שלא כתוב בה" (הכלל של אופק). מילה שכתובה בשלוחה לא מורידה אותה; רק אלכסון אחד או קווקוו.
- X ממולא, נישה סגורה בקירות, תיבת X עמוקה, מפזר תקרה ריבועי: הכללים הקודמים.

### עדיין לא
- פיר שמצויר כמלבן בתוך מלבן (דפנות במרווח 10 עד 25 ס"מ), בלי X ובלי כיתוב: אי אפשר להבדיל אותו משולחן עם קנט בלי שרטוטים אמיתיים.
- עמוד או פיר במילוי מלא (שחור או אפור): הקריאה מה-PDF לא שומרת מילויים. בתמונה, X ממולא כבר מטופל.
- קווקוו של נקודות (בטון), קווקוו מקווקו, וקווקוו שנשמר ב-PDF כתמונה.
- כיתוב שמצויר כקווים ולא כטקסט, וכיתוב שנשמר אות אחרי אות.
- ארון גבוה שמסומן באלכסון אחד: לא מוצע כארון.
- תיבת X שסגורה בקירות משלושה צדדים (פיר בגרעין הבניין): בדיקת הנישה פועלת רק על שולחנות.
- לוח חשמל (מלבן צר עם קווים צפופים) ועמדת כיבוי שקועה (75 × 30): הראשון צר מדי כדי להיקרא כארון, והשני מסומן ממילא "דורש בדיקה" כארון רדוד.
- Frameless chosen (v1.79.1): a row of facing pairs is one frameless partition with cells on both sides (shape H), up to six modules each, its screens not placed again.

## v1.80.2 (owner, 9.12.2026)
- The drawing is to scale: a box measured 183 cm is placed at 183 (the configurator takes any length 100–400), not rounded to 180. A box drawn to scale at an odd size with its chairs is taken as drawn, not marked for a look.
- A line drawn in pieces that meet end to end counts as one line, so a box whose side is split still closes.
- A chair drawn as an arch (its back, seen from behind) counts as a chair, also when the arch sits in a small box.
- A desk with two chairs drawn along one side (the shift managers' desk, "אחמ״שים" 183/70) gets a chair for each.
- Red cross-hatched columns round the floor are structure: never furniture.

## v1.80.3
- **קסקט על ארון/יחידת מגירות**: הקסקט מכסה את החזיתות עד קו הפנים שלהן ועוד 4 מ"מ, כך שחזית לא יוצאת ממנו (לא מהבהב).
- **שורת עמדות פריימלס H**: רוחב מודול = המרווח הנמדד בין העמדות בשורה; עומק הצד = חציון אורך הקווים המצוירים שחוצים את השורה מהשדרה. הכיסאות בתוך התא (חצי עומק השולחן + 10 ס"מ).
- **עמדה סגורה במחיצות (U)**: שולחן בודד (≥110) עם קו חיצוני 2–12 ס"מ מאחוריו שעוטף את קצותיו (אורכו = השולחן + אותו מרווח בכל צד, ±4 ס"מ), ושני קווי צד 2–12 ס"מ מחוץ לקצוות שמתחילים עד 15 ס"מ מאחור ומגיעים S+10 עד S+55 ס"מ קדימה → מחיצה פריימלס בצורת ח (U) ברוחב השולחן כפי שמצויר, עומק = הגעת קווי הצד, בכל מצב (גם בלי לבחור פריימלס). קיר או קצה של שולחן שכן מאחור לא עוצרים בקצה השולחן ולכן לא נספרים. כיסאות לפי מספר הכיסאות שזוהו בצד העובד.

## v1.80.4
- **כפתור "+ הוספת כיסאות" בסרגל העליון** (גלוי תמיד אחרי העלאת שרטוט): בלי זיהוי מחדש. מציב את הכיסאות שהזיהוי ראה בשרטוט ולא הוצבו (נשמרים עם התכנון, רק לרהיטים שעדיין בתכנון), ובנוסף כיסא עבודה מול כל שולחן עבודה/מנהל שאין לו כיסא.
- **ביטול פעולה אחרונה**: כפתור "↶ ביטול" ו-Ctrl+Z / ⌘Z, עד 40 צעדים אחורה.

## v1.80.5 (מנוע)
- **שלוחה רתומה**: הפלטה של השלוחה מכסה את כל יחידת המגירות – עוברת את קו החזיתות ב-4 מ"מ ואת קצה היחידה. חזית לעולם לא יוצאת מהפלטה.
- **מספר מגירות**: ברירת מחדל 4 מגירות ביחידה, אפשר לבחור 3 ("מספר מגירות" בשלוחה).

## v1.80.6 (מנוע)
- **טריקה שקטה** בשולחן עבודה ושולחן מנהל עם שלוחה: תוספת בלבד (כבוי כברירת מחדל), 100 ₪ למגירה לפי מחירון הספק כמו ביחידת מגירות.

## v1.80.7 (מנוע)
- **אורך שלוחה**: אפשר להקליד מידה ידנית ("אחר"), 60–240 ס"מ, בשלוחה רתומה ורוכבת.
- **פתיחה בטאץ׳** הוסרה מידיות השלוחה בשולחנות; נשארת רק במטבחים.

## v1.80.8 (מנוע)
- **תוויות מידות**: התלת־מימד מציג עד 6 תוויות מידה (היו 3), כך שאורך השלוחה וגובה ארון השלוחה מופיעים.

## v1.80.9 (מנוע)
- **פלטה 40 מ״מ, קנט ישר** נוספה לסוגי הפלטות (שולחן עבודה, מנהל, עמדות, שלד לשולחן). אין לה מחיר במחירון – בבחירתה המחיר עובר ל"לפי הצעת מחיר".

## v1.81.0 (מנוע)
- **"הצג עם כיסאות"** בשולחן עבודה, שולחן מנהל, עמדות ושלד: כיסא טולי. בשולחן ישיבות נשאר הכיסא הקיים.

## v1.81.1 (מנוע, דלפקים)
- **פסים/פלוטים ב-Milano ו-Vienna** עומדים בתוך קו המתאר, צמודים לגוף (לא באוויר), והרוכב מכסה אותם.
- **Berlin עם פסים או אלומיניום**: הרוכב (קסקט עליון) יוצא מעל הפסים ב-4 מ״מ, גם בצד של הפינה; הפסים עולים עד הרוכב.
- **Brooklyn**: משטח השולחן הנמוך מכסה את הפסים מלפנים ובצד.

## 1.82.0 (ארונות ואחסון: קיר ארונות באלכסון אחד, ארון עד התקרה, X בתוך מסגרת; מהלימוד של 10.12)

### שורה של תיבות צמודות עם אלכסון אחד היא קיר ארונות
- יש משרדים שמסמנים ארון באלכסון אחד ולא ב-X, ושומרים את ה-X למעליות. תיבה בודדת עם אלכסון אחד נשארת סימון ולא רהיט (1.80.0).
- שלוש תיבות ומעלה, כל אחת עם אלכסון אחד בלבד, שעומדות צמודות זו לזו (רווח עד 4 ס"מ), על אותו קו ובאותו עומק (30 עד 65 ס"מ, סטייה עד 3), כל אחת ברוחב 40 עד 125 ס"מ ולא ריבועית (רוחב לפחות 1.2 מהעומק): כל תיבה היא ארון נמוך, ותמיד מסומנת "דורש בדיקה".
- תיבה בשורה כזו שהיא במידה של שולחן עבודה (למשל 120 × 60) נשארת עם הכלל של 1.80.0: בלי כיסא היא לא מוצעת.
- לא נתפסות: שתי תיבות בלבד, תיבות ריבועיות (סבכות 60 × 60), תיבות שרחוקות זו מזו, תיבות בעומק שונה, ותיבות רדודות מ-30 ס"מ.

### מלבן שמלא בקווים צפופים לאורכו אינו שולחן ואינו שלוחה
- כך מסמנים ארון מהרצפה עד התקרה ונגרות קבועה: שישה קווים ומעלה בתוך התיבה, מקבילים לצלע הארוכה שלה, כל אחד לאורך 85% ממנה ומעלה, במרווח קבוע של 1.5 עד 9 ס"מ.
- תיבה כזו במידת שולחן עבודה או שולחן ישיבות: בלי כיסא ובלי שלוחה היא לא מוצעת, ועם כיסא היא מסומנת "דורש בדיקה".
- תיבה כזו בקצה של שולחן אינה השלוחה שלו.
- לא נספרים: קו אחד עד חמישה (תעלת כבלים, קנט, מסגרת פנימית), קווים לרוחב התיבה, קווים קצרים, קווי ריצוף שעוברים מתחת לשולחן (הקצוות שלהם מחוץ לתיבה), וקווי לוחות במרווח של יותר מ-9 ס"מ.

### X בתוך מסגרת סגורה
- תיבת X שיושבת בתוך תיבה סגורה נוספת, במרווח של 6 עד 30 ס"מ מכל ארבעת הצדדים, מסומנת "דורש בדיקה": אולי מעלית או פיר שהדפנות שלו מצוירות. היא לא יורדת.
- קסקט או קו כפול של ארון (מרווח של 1 עד 4 ס"מ), ארון בתוך חדר גדול, וארון שצמוד לאחת מצלעות המסגרת: לא נתפסים.

### תיקון לכלל של 1.80.0
- תיבה בקצה של שולחן שנפסלה כשלוחה (אלכסון אחד, קווקוו, או קווים צפופים) חזרה עד היום כ"שלוחה לפי קו אחד" (1.54.0), דרך הצלע של אותה תיבה. מעכשיו לא: השולחן נשאר בלי שלוחה, ומסומן "דורש בדיקה" עם ההסבר.

### עדיין לא
- ארון נמוך שמצויר כמלבן ריק בלי שום סימן, וארון תיקיות (מלבן עם ידית בצלע הקצרה): לא מוצעים כארון. מלבן ריק ליד קיר הוא גם ספסל, אדן או מזגן.
- ארון עד התקרה (קווים צפופים) לא מוצע כארון גבוה, רק לא נקרא כשולחן.
- קו מקווקו לאורך ארון (ארון תלוי מעליו), וארונות של Revit שמצוירים כולם בקו מקווקו: הקריאה מה-PDF לא יודעת אם קו הוא מקווקו.
- דלתות פתוחות של לוקרים ושל ארונות (קשתות קטנות) עדיין נספרות כקשתות כיסא.
- שורת ארונות באלכסון אחד שעומדת באלכסון לגיליון, ותיבות שהצלעות שלהן משותפות ומצוירות כמלבן ארוך אחד עם קווי חלוקה.
- X בתוך מסגרת שמצוירת בקווים נפרדים ולא כתיבה סגורה, או שנסגרת בקירות.
