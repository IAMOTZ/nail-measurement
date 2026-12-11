# Ground-truth nail measurements

This folder holds hand-measured nail sizes, recorded next to the app's readings. They tell us:

1. **How accurate the app's own measurement is.** We compare the app with the caliper straight width.
2. **How much the nail's curve adds.** We compare the straight width with the width around the curve.
3. **Whether the tip chart maps correctly.** We compare the width around the curve with the tip that actually fits.

- `nail-measurements.csv`: one row per nail. It is pre-filled with 10 rows for person `P01`. Copy those 10 rows for each new person and change the `person_id`.
- `photos/`: the app photos, named as described below.

---

## What you need

- **Digital calipers** (0.01 mm resolution, about $15–20).
- **Thin masking tape**, about 6 mm wide, or thin paper strips, plus a **fine-tip pen**.
- A **tip sizing kit**, ideally the brand you actually use.
- A **standard bank or ID card**, for the app.
- The **phone with the app**, a table, and good even light. Daylight from a window or a bright ceiling light works; avoid harsh spotlights.
- This CSV, open on a laptop or printed out.

Allow about **30–40 minutes per person**.

---

## Before you start

1. **Ask for consent.** Explain that photos of their hands will be kept privately and used only to improve the app's measurements. Record `yes` or `no` in `consent_photos`. If they say no, still do the manual measurements, but don't keep the photos.
2. **Assign an ID**, such as `P01` or `P02`. Don't record names in the CSV.
3. **Fill in the describe-the-nail columns** for each nail. Use these values so the data can be compared:
   - `curve`: `flat`, `medium` or `strong`. Look down the nail from the fingertip: how much does it arch?
   - `polish`: `none`, `light` (clear, nude or pale) or `dark` (red, black or other deep colours)
   - `nail_length`: `short` (no free edge), `medium` or `long`
   - `skin_tone`: optional and self-described. Leave it blank if they prefer.
4. **Record** `date` (YYYY-MM-DD) and `measured_by`. The same person should do the manual measurements for everyone, ideally the nail tech.

---

## Measuring one person

Do the steps in this order. The app photos come first, so tape and pen marks don't show up in the photos.

### Step 1: App photos

1. Open the app, choose **Measure with a bank card**, and follow the on-screen photo tips. Use one photo for the four fingers of each hand, plus a separate photo for each thumb.
2. Measure each nail in the app and write the mm reading in `app_mm`.
   - Set `app_method` to `card`, or to `lidar` on a Pro iPhone.
   - Set `snap_used` to `y` if you used **Snap to edges**, otherwise `n`.
3. **Save the photos.** After taking each photo in the app, also save it to the phone, or take it with the phone camera and use **Choose from library**. Name the files `P01_left_fingers.jpg`, `P01_left_thumb.jpg`, `P01_right_fingers.jpg` and `P01_right_thumb.jpg`. Put each file name in `photo_file` for the matching nails.
4. **Repeat check, for every third person.** Retake the photos for one hand and measure again. Put the new readings in `app_mm_repeat`. This shows how much the app varies when nothing has changed.

### Step 2: Straight width, with calipers

For each nail:

1. Find the **widest point** of the nail across the finger. This is usually around the middle of the nail, not at the free edge.
2. Close the caliper jaws gently onto the two **sidewalls**, where the nail disappears under the skin. Hold the calipers straight across the nail, at a right angle to the finger. **Don't squeeze the skin.**
3. Record the reading in `straight_mm_1`. Lift the calipers away, measure again, and record it in `straight_mm_2`.
4. If the two readings differ by **more than 0.3 mm**, measure a third time and record it in `straight_mm_3`.

### Step 3: Width around the curve, with tape

For each nail:

1. Lay a strip of masking tape **across the widest point**, from one sidewall to the other. Press it down so it follows the nail's curve.
2. With the fine pen, **mark both sidewalls on the tape**, at the same points the caliper jaws touched.
3. Peel the tape off, stick it **flat** on the table or card, and measure between the two marks with the calipers. Record the reading in `curve_mm_1`.
4. Repeat with a fresh strip and record it in `curve_mm_2`. If the two readings differ by more than 0.3 mm, do a third and record it in `curve_mm_3`.

### Step 4: Best-fitting tip

1. Try tips from the sizing kit on each nail. The right tip covers **sidewall to sidewall**, without overhanging the skin or leaving nail exposed.
2. Record the size in `best_tip_size` and the brand in `tip_brand`.
3. If no size fits well, or the nail is between two sizes, say so in `tip_fit_notes`, for example `between 4 and 5, chose 4`.

### Step 5: Check before they leave

- Every nail has at least `straight_mm_1`, `straight_mm_2`, `curve_mm_1`, `curve_mm_2` and `best_tip_size` filled in.
- The photos are saved and named, and `photo_file` is filled in.
- Anything unusual is noted in `notes`: a broken or bitten nail, a very short nail bed, a bandage, a lot of hand movement.

---

## Who to include

- **Minimum:** 3 people (30 nails).
- **Better:** 6–8 people (60–80 nails), covering:
  - flat, medium and strongly curved nails
  - small and large hands
  - a range of skin tones
  - no polish, light polish and dark polish
  - short and long nails

## Tips for consistent data

- Measure **every nail at the same spot**: the widest point, sidewall to sidewall.
- Use the **same calipers and the same person** for all the manual measurements.
- Don't round. Record the calipers' reading as shown, for example `13.42`.
- If you're unsure about a reading, note it in `notes` rather than leaving it out.

## When you're done

Send the CSV and the `photos/` folder back for analysis. Don't commit the photos to a public repository: they're participants' hand images. Keep them in a private shared folder.
