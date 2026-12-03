# Female Fam artwork

Drop six transparent WebP poses in this folder with exactly these names:

```
hello.webp
proud.webp
presenting.webp
wow.webp
thumbs-up.webp
steaming.webp
```

To slice a 3×2 pose sheet (top row: hello, proud, presenting; bottom row: wow,
thumbs-up, steaming), run:

```bash
node scripts/import-mascot-sheet.mjs path/to/female-sheet.png female
```

To build the female counterpart from the approved male art (bow that replaces the
necktie, plus lashes and cheek blush):

```bash
node scripts/build-female-overlays.mjs <mascot-male-dir>
```

Both write transparent WebPs named after the poses into this folder.

The app only enables the male/female switch once **all six** files exist here, so
a partial asset drop can never leave broken poses in the UI.
