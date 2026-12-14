// Articulated creature rigs. Anchor points and masks are measured in pixels
// on the source sheets in tools/art. Only the baked poses ship with the game.
const { createCanvas, loadImage, Path2D } = require('@napi-rs/canvas');
const { sin, cos, atan2, hypot, max, min, sqrt, PI } = Math;
const tau = PI * 2;
const { stride, unitSize } = require('../src/enemies.js');
const travel = (id, w) => (w * 70 * stride[id]) / unitSize[id];
const at = (point, dx, dy) => [point[0] + dx, point[1] + dy];
const between = (a, b) => hypot(a[0] - b[0], a[1] - b[1]);
const direction = (a, b) => atan2(b[1] - a[1], b[0] - a[0]);

// Split the painted limb at the elbow/hock and wrist. Bind its three
// overlapping pieces to the joints of the stride, keeping the paw level
// on the ground even as the angles of the long bones change.
const beasts = {
  1: {
    view: [255, 456, 497],
    tint: '#ffb23b',
    eye: [450, 191],
    body: 'M117 231 L160 187 248 79 494 75 509 253 444 298 400 325 Q360 374 289 325 L241 309 Q172 361 124 297Z',
    tail: [145, 240, 'M4 23H250V181L175 207 162 261 78 307H3Z'],
    hind: [
      [169, 282],
      [91, 373],
      [62, 432],
      'M118 228L193 244 182 320 157 346 91 387 64 377 84 342Z',
      'M88 350L127 357 79 415 82 436 45 444 30 414Z',
      'M41 418L82 423 104 464 33 466Z',
    ],
    fore: [
      [334, 287],
      [368, 376],
      [412, 438],
      'M295 256L375 275 366 330 400 373 360 399 312 349 280 354Z',
      'M359 345L391 354 427 424 433 442 399 453 360 392 336 373Z',
      'M391 419L428 422 471 470 389 467Z',
    ],
  },
  2: {
    view: [776, 457, 496],
    tint: '#ff553e',
    eye: [941, 148],
    body: 'M547 198L664 158 637 5H1004V317L907 323 843 334 768 331 714 299 631 331 579 312Z',
    hind: [
      [661, 273],
      [608, 347],
      [576, 437],
      'M603 260L704 250 695 315 607 372 577 345 587 320Z',
      'M590 328L636 335 604 404 594 440 551 446 551 404Z',
      'M550 426L586 420 608 458 548 466Z',
    ],
    fore: [
      [864, 286],
      [892, 361],
      [923, 439],
      'M820 260L898 271 885 318 920 356 899 384 849 339 833 319Z',
      'M860 339L899 338 948 436 913 448 877 373Z',
      'M908 425L940 421 965 462 906 468Z',
    ],
    tail: [912, 141, 'M645 3H987V129L954 148 921 134 894 121 828 146 764 178 659 171Z'],
  },
  8: {
    view: [1276, 451, 486],
    tint: '#57eaff',
    eye: [1467, 227],
    body: 'M1181 283L1256 250 1306 125H1531V318L1431 343 Q1387 362 1310 331 Q1225 351 1189 321Z',
    tail: [1234, 294, 'M1028 3H1327V222L1267 254 1228 298 1218 327 1089 373 1026 357Z'],
    hind: [
      [1263, 304],
      [1198, 372],
      [1161, 435],
      'M1204 289L1294 283 1286 338 1208 386 1169 390 1166 357Z',
      'M1176 356L1225 346 1177 423 1180 440 1140 445 1137 396Z',
      'M1138 416L1175 424 1206 456 1143 461Z',
    ],
    fore: [
      [1395, 307],
      [1419, 380],
      [1444, 435],
      'M1360 289L1420 292 1415 347 1445 376 1413 397 1384 368 1350 362Z',
      'M1380 348L1420 349 1463 431 1431 446 1411 393Z',
      'M1423 420L1465 428 1483 457 1429 462Z',
    ],
  },
  11: {
    view: [264, 964, 499],
    tint: '#3ce7ff',
    eye: [461, 630],
    body: 'M29 667L45 495 450 493 519 609 517 788 418 837 339 823 287 806 235 786 170 812 123 841 83 797Z',
    tail: [154, 757, 'M7 618L95 615 196 683 167 780 132 836 91 885 79 948 39 970 5 943Z'],
    hind: [
      [187, 758],
      [128, 863],
      [107, 934],
      'M135 707L227 713 208 798 131 889 111 866 129 806Z',
      'M124 834L165 839 139 909 137 946 86 949 80 898Z',
      'M87 933L126 920 156 971 78 972Z',
    ],
    fore: [
      [349, 760],
      [389, 854],
      [434, 936],
      'M300 710L390 733 381 801 431 856 399 893 331 850 288 881 302 783Z',
      'M340 815L392 818 445 927 456 948 413 952 382 880Z',
      'M402 923L449 924 494 969 408 973Z',
    ],
  },
  12: {
    view: [768, 967, 530],
    tint: '#ffba37',
    eye: [930, 623],
    body: 'M527 703L611 488 996 483 1014 679 1012 812 938 866 894 858 846 830 801 836 704 807 609 838 557 880 525 878Z',
    tail: [896, 620, 'M541 477H1011V621L971 605 909 623 865 627 815 672 734 697 606 684 549 660Z'],
    hind: [
      [665, 770],
      [613, 861],
      [576, 947],
      'M605 751L711 736 701 812 619 885 577 861 594 829Z',
      'M588 839L637 838 604 913 607 949 551 954 549 924Z',
      'M549 932L600 929 604 975 543 973Z',
    ],
    fore: [
      [835, 778],
      [864, 862],
      [903, 944],
      'M797 738L864 749 874 827 893 868 856 898 810 844 788 823Z',
      'M825 827L862 835 925 937 913 954 869 932 852 883Z',
      'M867 929L917 929 954 976 873 976Z',
    ],
  },
  18: {
    view: [1273, 962, 544],
    tint: '#ff63e3',
    eye: [1481, 683],
    body: 'M1158 802L1314 651 1366 574 1529 581 1534 821 1471 844 1387 849 1339 834 1291 818 1223 870 1173 863Z',
    tail: [1230, 802, 'M1018 477H1343V732L1248 774 1208 832 1159 897 1021 908Z'],
    hind: [
      [1264, 796],
      [1202, 881],
      [1171, 948],
      'M1203 777L1303 768 1299 827 1205 902 1163 881 1173 844Z',
      'M1174 860L1231 856 1184 926 1194 948 1154 953 1141 902Z',
      'M1145 930L1180 933 1203 971 1147 969Z',
    ],
    fore: [
      [1390, 806],
      [1439, 892],
      [1479, 950],
      'M1357 780L1421 793 1425 837 1463 884 1437 905 1380 873 1341 887 1356 838Z',
      'M1396 847L1431 850 1495 948 1469 953 1420 895Z',
      'M1452 934L1491 934 1529 968 1457 973Z',
    ],
  },
};

// Shell, eye, and independently hinged legs. Each leg starts at its socket
// on the shell and bends through the knee to a pointed claw.
const shells = {
  0: {
    view: [218, 370, 437],
    tint: '#ff8411',
    eye: [320, 245],
    gem: [146, 171],
    body: 'M18 45H421V352L349 361 311 293 262 282 203 310 131 290 58 253 25 257Z',
    legs: [
      [[127, 254], [71, 282], [27, 350], 24, 'M5 247L138 221 159 259 36 360H7Z'],
      [[137, 274], [99, 306], [69, 368], 24, 'M38 365L74 286 141 250 155 297 95 335 78 381Z'],
      [[204, 271], [185, 317], [195, 372], 24, 'M154 345L163 299 195 249 227 276 200 326 207 383H180Z'],
      [[250, 288], [275, 310], [299, 365], 22, 'M235 275L254 271 296 302 314 374 290 376 263 334Z'],
    ],
  },
  3: {
    view: [668, 371, 453],
    tint: '#4ae9ff',
    eye: [789, 233],
    gem: [577, 152],
    body: 'M431 6H884V240L821 288 761 288 680 315 625 301 541 291 462 288 435 321Z',
    legs: [
      [[562, 251], [504, 296], [475, 355], 31, 'M441 366L459 306 473 279 568 239 591 289 528 311 511 364Z'],
      [[644, 267], [607, 316], [596, 371], 33, 'M560 372L568 312 606 265 649 240 662 277 632 343 635 379Z'],
      [[700, 269], [734, 304], [772, 361], 36, 'M674 250L716 243 776 297 821 365 742 375 706 328Z'],
    ],
  },
  6: {
    view: [1104, 368, 477],
    tint: '#ff41bb',
    eye: [1206, 246],
    gem: [1020, 163],
    body: 'M891 30H1280V228L1242 319 1200 303 1128 310 1047 315 958 282 892 246Z',
    legs: [
      [[1020, 244], [954, 278], [896, 357], 23, 'M883 374L893 279 1005 207 1046 237 966 306 905 374Z'],
      [[1070, 253], [1034, 287], [1002, 365], 23, 'M979 377L1001 294 1043 218 1087 234 1041 327 1008 379Z'],
      [[1105, 255], [1093, 287], [1097, 365], 21, 'M1062 365L1070 264 1108 212 1137 256 1105 316 1110 378Z'],
      [[1158, 280], [1188, 320], [1207, 365], 19, 'M1121 262L1178 263 1217 365 1205 377 1152 311Z'],
    ],
  },
  9: {
    view: [1551, 368, 451],
    tint: '#60cdff',
    eye: [1612, 208],
    gem: [1530, 141],
    body: 'M1335 19H1701V262L1612 285 1577 318 1514 327 1461 296 1384 290 1338 272Z',
    legs: [
      [[1411, 267], [1369, 296], [1347, 350], 19, 'M1332 356V272L1414 239 1418 276 1355 358Z'],
      [[1446, 270], [1404, 292], [1393, 365], 23, 'M1368 349L1383 289 1445 248 1458 276 1415 318 1400 371Z'],
      [[1498, 274], [1472, 303], [1486, 364], 24, 'M1448 319L1459 260 1500 238 1505 273 1499 371 1477 374Z'],
    ],
    claws: [
      [1683, 236, 'M1681 186L1770 207 1770 365 1657 369 1665 276Z'],
      [1546, 249, 'M1500 265L1515 206 1581 227 1666 303 1660 376 1540 364Z'],
    ],
  },
  10: {
    view: [218, 833, 487],
    tint: '#ff6709',
    eye: [361, 629],
    gem: [115, 605],
    body: 'M1 428H427V725L358 714 311 673 212 652 205 685 340 695 380 730 339 769 240 747 96 765 6 753Z',
    legs: [
      [[86, 706], [53, 748], [26, 823], 19, 'M10 832V742L80 680 108 717 34 836Z'],
      [[117, 724], [93, 769], [74, 829], 22, 'M54 841L61 765 112 704 137 749 90 839Z'],
      [[144, 739], [137, 789], [143, 839], 21, 'M108 831L113 738 150 716 167 757 154 847Z'],
      [[186, 731], [199, 767], [220, 827], 24, 'M150 717L201 719 229 832 209 840 169 757Z'],
      [[248, 728], [290, 756], [322, 822], 21, 'M221 714L267 717 323 759 330 831 302 832 262 765Z'],
      [[309, 717], [373, 756], [423, 808], 20, 'M291 701L339 699 436 766 435 822 407 826 350 749Z'],
    ],
  },
  13: {
    view: [657, 830, 458],
    tint: '#ff3841',
    eye: [787, 676],
    gem: [595, 611],
    body: 'M434 443H886V691L823 741 750 738 689 768 605 742 552 756 468 757 438 783Z',
    legs: [
      [[554, 719], [515, 767], [477, 824], 40, 'M443 831L467 749 547 687 588 732 527 800 520 838Z'],
      [[649, 711], [614, 765], [604, 838], 39, 'M552 814L574 745 648 667 688 724 654 841 567 845Z'],
      [[713, 722], [747, 763], [791, 830], 34, 'M670 704L733 685 786 746 832 836 753 846 728 787Z'],
    ],
  },
  16: {
    view: [1100, 840, 481],
    tint: '#ff6bd9',
    eye: [1206, 673],
    gem: [1037, 570],
    body: 'M884 464H1303V661L1242 745 1167 772 1045 778 931 742 881 698Z',
    legs: [
      [
        [1010, 657],
        [937, 726],
        [897, 827],
        26,
        'M883 843L888 733 960 651 1018 629 1025 660 933 773 906 842Z',
      ],
      [
        [1064, 664],
        [1015, 736],
        [975, 839],
        27,
        'M951 842L960 729 1037 642 1071 633 1090 706 1023 789 987 853Z',
      ],
      [[1100, 688], [1077, 749], [1088, 839], 26, 'M1043 823L1058 717 1105 647 1130 689 1099 753 1104 847Z'],
      [[1148, 717], [1190, 765], [1217, 834], 20, 'M1115 702L1157 685 1225 778 1224 841 1201 841 1163 763Z'],
    ],
  },
  19: {
    view: [1548, 827, 455],
    tint: '#ce65ff',
    eye: [1604, 651],
    gem: [1502, 553],
    body: 'M1332 420H1710V688L1620 760 1450 768 1334 695Z',
    legs: [
      [[1407, 717], [1361, 749], [1346, 817], 24, 'M1328 820V714L1394 670 1420 712 1362 823Z'],
      [[1434, 699], [1396, 739], [1390, 829], 25, 'M1354 815L1365 732 1431 663 1456 718 1412 790 1404 840Z'],
      [[1490, 695], [1464, 736], [1480, 828], 29, 'M1439 816L1439 710 1482 654 1518 687 1494 754 1499 835Z'],
    ],
    claws: [
      [1686, 690, 'M1664 657L1703 631 1772 662 1772 850 1655 847 1655 749Z'],
      [1535, 708, 'M1492 714L1518 646 1590 670 1664 744 1663 847 1553 834 1501 781Z'],
    ],
  },
};

module.exports = async function creatures(p, cell, glow) {
  const art = {};
  for (const name of ['mammals', 'arthropods', 'spirits'])
    art[name] = await loadImage('tools/art/' + name + '.webp');
  // Distant limbs have the same texture as close ones, in the cool body shadow.
  function unlit(sheet) {
    const c = createCanvas(sheet.width, sheet.height),
      g = c.getContext('2d');
    g.drawImage(sheet, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = '#06132b91';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }
  const masks = new Map();
  function draw(image, clip) {
    if (!masks.has(clip)) masks.set(clip, new Path2D(clip));
    p.save();
    p.clip(masks.get(clip));
    p.drawImage(image, 0, 0);
    p.restore();
  }
  function rotate(image, mask, pivot, angle, x = 0, y = 0) {
    p.save();
    p.translate(pivot[0] + x, pivot[1] + y);
    p.rotate(angle);
    p.translate(-pivot[0], -pivot[1]);
    draw(image, mask);
    p.restore();
  }
  // Place a textured bone between two joints in its new pose.
  function bone(image, path, a, b, start, end, widths) {
    p.save();
    p.translate(...start);
    p.rotate(direction(start, end));
    p.scale(between(start, end) / between(a, b), 1);
    // Rounded overlapping ends keep fur continuous as joints turn, while
    // the tapered mask excludes pieces of the opposite leg behind the bone.
    if (widths) {
      const [wide, narrow] = widths,
        len = between(a, b);
      p.beginPath();
      p.arc(0, 0, wide, PI / 2, 1.5 * PI);
      p.arc(len, 0, narrow, -PI / 2, PI / 2);
      p.closePath();
      p.clip();
    }
    p.rotate(-direction(a, b));
    p.translate(-a[0], -a[1]);
    draw(image, path);
    p.restore();
  }
  function light(x, y, r, color, strength = 1) {
    p.save();
    p.globalAlpha = strength;
    glow(x, y, r, r, [0, '#ffffff'], [0.11, color + 'ef'], [0.36, color + '55'], [1, color + '00']);
    p.restore();
  }
  function floor(y, w, tint) {
    glow(50, y, w, 9, [0, '#000316fd'], [0.59, '#010614a1'], [1, '#010b1500']);
    glow(50, y - 1, w, 7, [0, tint + '47'], [1, tint + '00']);
  }
  function stage([x, y, width], ground = 87) {
    p.translate(50, ground);
    p.scale(100 / width, 100 / width);
    p.translate(-x, -y);
  }
  // Contact to toe-off follows travel exactly. During recovery the paw folds
  // beneath the torso and reaches ahead just before the next contact.
  function step(t, stance, travel, lift) {
    const swing = max(0, (t - stance) / (1 - stance));
    const gait = t < stance ? 0.5 - t / stance : -0.5 * cos(PI * swing);
    const h = sin(PI * swing);
    return [gait * travel * stance, -lift * h * (1 + 0.25 * cos(PI * swing)), h];
  }
  function mammal(id, q, farArt) {
    const beast = beasts[id],
      [x, ground, w] = beast.view;
    const stag = id === 2 || id === 12,
      a = q * tau;
    const bob = stag ? 6 * cos(2 * a + 0.15) : -7 + 14 * cos(2 * a - 1.64);
    const pitch = stag ? 0.026 * sin(a) : 0.095 * cos(a + 0.32);
    floor(87, stag ? 43 : 48, beast.tint);
    stage(beast.view);
    const span = travel(id, w);
    const pivot = [x, ground - 166];
    const position = ([u, v]) => [
      x + (u - x) * cos(pitch) - (v - pivot[1]) * sin(pitch),
      pivot[1] + bob + (u - x) * sin(pitch) + (v - pivot[1]) * cos(pitch),
    ];
    function leg(front, far) {
      const [root, joint, ankle, upper, lower, foot] = front ? beast.fore : beast.hind;
      const image = far ? farArt : art.mammals;
      const t = (q + (front ? 0.5 : 0) + (far ? (stag ? 0.5 : 0.128) : 0)) % 1;
      const [sweep, rise, fold] = step(t, stag ? 0.54 : 0.244, span, stag ? 35 : 67);
      const hip = at(position(root), far ? -9 : 0, far ? -6 : 0);
      const wrist = [
        hip[0] + sweep + (front ? 19 : -24) + (front ? -39 : 22) * fold,
        ankle[1] + rise - (far ? 10 : 0),
      ];
      // Solve the elbow from the shoulder and planted foot. Reverse the bend
      // at the hind hock. Allow a small reach at the end of full extension.
      const reach = between(hip, wrist);
      const l1 = between(root, joint),
        l2 = between(joint, ankle);
      const along = min(0.74, max(0.32, (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach * reach)));
      const bend = (front ? 1 : -1) * min(0.42, sqrt(max(0, l1 * l1 - (along * reach) ** 2)) / reach);
      const dx = wrist[0] - hip[0],
        dy = wrist[1] - hip[1];
      const knee = [hip[0] + along * dx - bend * dy, hip[1] + along * dy + bend * dx];
      const width = stag ? (id === 2 ? 15 : 19) : id === 11 ? 27 : id === 1 ? 22 : 14;
      bone(image, lower, joint, ankle, knee, wrist, [width * 1.14, width]);
      rotate(image, foot, ankle, 0.65 * fold, wrist[0] - ankle[0], wrist[1] - ankle[1]);
      bone(image, upper, root, joint, hip, knee, [width * (front ? 2.1 : 2.6), width * 1.2]);
    }
    leg(false, true);
    leg(true, true);
    const [tx, ty, tail] = beast.tail;
    const anchor = position([tx, ty]);
    rotate(
      art.mammals,
      tail,
      [tx, ty],
      pitch + (stag ? 0.016 : 0.105) * sin(a - 0.8),
      anchor[0] - tx,
      anchor[1] - ty
    );
    rotate(art.mammals, beast.body, pivot, pitch, 0, bob);
    leg(false, false);
    leg(true, false);
    light(...position(beast.eye), stag ? 25 : 32, beast.tint, 0.82 + 0.14 * cos(a));
  }
  function crawl(id, q, farArt) {
    const shell = shells[id],
      [x, ground, w] = shell.view,
      a = q * tau;
    const { legs, tint, claws, eye, gem } = shell;
    const spider = id === 6 || id === 16,
      chain = id === 10;
    const pitch = (chain ? 0.042 : 0.022) * cos(a),
      bob = (chain ? 8 : 4) * sin(a * 2);
    const pivot = [x, ground - 128];
    floor(87, 47, tint);
    stage(shell.view);
    const stride = travel(id, w);
    function leg(i, far) {
      const [root, joint, tip, width, path] = legs[i];
      const offset = chain ? i / legs.length : spider ? i * 0.625 : i * 0.5;
      const t = (q + offset + (far ? 0.5 : 0)) % 1;
      const [shift, rise, lift] = step(t, 0.42, stride, spider ? 31 : 22);
      const hip = at(root, far ? 46 : 0, bob + (root[0] - x) * pitch - (far ? 11 : 0));
      const end = at(tip, shift + (far ? 52 : 0), rise - (far ? 23 : 0));
      end[0] = min(x + w * 0.493, max(x - w * 0.476, end[0]));
      const knee = at(joint, shift * 0.49 + (far ? 50 : 0), bob - 15 * lift - (far ? 16 : 0));
      const image = far ? farArt : art.arthropods;
      bone(image, path, joint, tip, knee, end, [width * 1.4, width * 0.65]);
      bone(image, path, root, joint, hip, knee, [width, width * 1.33]);
    }
    for (let i = 0; i < legs.length - (chain ? 1 : 0); i++) leg(i, true);
    rotate(art.arthropods, shell.body, pivot, pitch, 0, bob);
    for (let i = 0; i < legs.length; i++) leg(i, false);
    if (claws)
      claws.forEach(([u, v, path], i) =>
        rotate(art.arthropods, path, [u, v], (i ? -1 : 1) * 0.109 * sin(a), 0, bob)
      );
    light(eye[0], eye[1] + bob + (eye[0] - x) * pitch, 30, tint, 0.86);
    light(gem[0], gem[1] + bob + (gem[0] - x) * pitch, chain ? 74 : 55, tint, 0.39 + 0.29 * sin(a));
  }

  // The leading wing rotates at its socket. Foreshortening follows the angle
  // of the wing plane, with the opposite pair visible a little beyond it.
  function flight(id, q) {
    const queen = id === 14,
      a = q * tau;
    const body = queen
      ? 'M8 819Q144 692 307 727L346 674 346 561H498V841L479 884V996H8Z'
      : 'M67 356L135 288 255 280 339 270 344 163 498 164 494 453H67Z';
    const wing = queen
      ? 'M2 464H315L360 734 334 742Q158 679 2 820Z'
      : 'M23 3H317L354 284 302 281 114 301 25 297Z';
    const [x, y] = queen ? [345, 730] : [344, 280];
    const [u, v] = queen ? [125, 853] : [140, 366];
    stage(queen ? [246, 988, 545] : [262, 451, 491], 93);
    const bob = sin(a) * 8;
    glow(u, v + bob, 130, 123, [0, '#ffec5aab'], [0.4, '#ffb30c5a'], [1, '#ff750000']);
    function beat(far) {
      const f = a + (far ? 0.34 : 0);
      const angle = 0.46 + 1.06 * cos(f);
      p.save();
      p.translate(x + (far ? 18 : 0), y + bob - (far ? 15 : 0));
      p.rotate(-0.49 + 0.15 * sin(f));
      p.scale(far ? 0.85 : 0.99, sin(angle) * 0.87);
      p.rotate(0.49);
      p.translate(-x, -y);
      p.globalAlpha = far ? 0.57 : 0.97;
      draw(art.spirits, wing);
      p.restore();
    }
    beat(true);
    rotate(art.spirits, body, [x, y], 0.057 * sin(a - 0.8), 0, bob);
    light(u, v + bob, queen ? 100 : 111, '#ffe54e', 0.92 + 0.08 * sin(a));
    beat(false);
  }
  function snail(id, q) {
    const elder = id === 15,
      a = q * tau;
    const view = elder ? [752, 947, 584] : [763, 400, 480];
    const [x, y] = elder ? [720, 867] : [699, 334];
    const shell = elder
      ? 'M494 439H911V731L883 789 788 843 677 896 512 891 480 834Z'
      : 'M517 16H880V255L852 266 774 332 689 371 570 367 518 293Z';
    const head = elder
      ? 'M681 868L794 813 881 748 907 553H1018V932L868 956 742 935Z'
      : 'M686 361L777 301 878 231 894 104H1008V381L867 400 768 384Z';
    const foot = elder
      ? 'M463 919L521 872 698 873 818 832 958 841 935 960 463 968Z'
      : 'M522 420L524 361 640 336 786 334 945 316 885 420Z';
    const tip = elder ? [953, 705] : [934, 216];
    floor(85, 47, '#72d3ca');
    stage(view, 85);
    // Three overlapping waves run under the foot while the head reaches ahead.
    for (let i = 0; i < 3; i++) {
      const t = a - i * 2.09;
      p.save();
      p.beginPath();
      p.rect(view[0] - view[2] / 2 + (i * view[2]) / 3 - 10, view[1] - 120, view[2] / 3 + 20, 155);
      p.clip();
      rotate(art.spirits, foot, [x, y], 0, 6 * sin(t), -4 + 4 * cos(t));
      p.restore();
    }
    const reach = 10 * sin(a);
    rotate(art.spirits, head, tip, 0.055 * cos(a + 0.3), reach, -5 * cos(a));
    rotate(art.spirits, shell, [x, y], 0.037 * sin(a - 0.7), -reach * 0.5, -4 - 4 * cos(a));
    light(tip[0] + reach, tip[1] - 5 * cos(a), 22, '#29deff', 0.68);
    light(elder ? 738 : 743, elder ? 531 : 55, 62, elder ? '#f7ff6a' : '#ffc62d', 0.5 + 0.34 * sin(a));
  }
  function toad(id, q) {
    const king = id === 17,
      a = q * tau;
    const [hip, knee, heel, toe, shoulder, elbow, wrist, chin, eye] = king
      ? [
          [1196, 748],
          [1078, 806],
          [1092, 874],
          [1181, 953],
          [1282, 721],
          [1251, 807],
          [1356, 927],
          [1427, 733],
          [1399, 589],
        ]
      : [
          [1170, 261],
          [1111, 291],
          [1098, 337],
          [1194, 397],
          [1302, 242],
          [1257, 289],
          [1315, 366],
          [1419, 238],
          [1383, 134],
        ];
    const [body, thigh, calf, foot, arm, forearm, paw, sac] = king
      ? [
          'M1019 457H1533V958L1408 927 1358 851 1353 829 1267 864 1173 880 1055 867Z',
          'M1019 766L1129 684 1219 713 1209 813 1063 885 1021 871Z',
          'M1013 781L1112 758 1125 876 1064 905 1027 859Z',
          'M1010 909L1066 837 1234 886 1275 949 1226 975 1024 973Z',
          'M1203 736L1264 676 1340 717 1287 847 1190 823Z',
          'M1194 817L1228 765 1293 770 1379 931 1319 952Z',
          'M1292 906L1347 871 1489 934 1432 980 1295 972Z',
          'M1324 709Q1411 649 1493 620L1533 645V820H1315Z',
        ]
      : [
          'M1041 45H1513V395L1413 383 1363 331 1275 348 1160 350 1105 316 1049 292Z',
          'M1050 255L1125 223 1221 277 1191 352 1052 348Z',
          'M1049 267L1114 267 1131 346 1077 376 1048 342Z',
          'M1056 326L1122 316 1256 365 1237 415 1084 414Z',
          'M1209 255L1328 178 1334 282 1259 330 1200 322Z',
          'M1208 288L1272 256 1343 368 1302 396 1240 357Z',
          'M1280 354L1323 338 1431 380 1419 430 1291 424Z',
          'M1322 207L1479 159 1514 202 1493 307 1336 303Z',
        ];
    // Fold all four feet at the apex. A moving ground shadow is drawn by
    // the client, at the actual contact point even on a long leap.
    stage(king ? [1275, 965, 601] : [1276, 416, 487], king ? 89 : 85);
    const push = max(0, sin(a - 1.42)),
      bob = -29 * push + 5 * cos(a);
    const pivot = at(hip, 68, 0),
      angle = -0.074 * push;
    const back = at(hip, 0, bob);
    const kneeAt = at(knee, -12 * push, bob);
    const heelAt = at(heel, -14 * push, -14 * push);
    const toeAt = at(toe, -31 * push - 13 * sin(a), -27 * push);
    const shoulderAt = at(shoulder, 0, bob);
    const elbowAt = at(elbow, 19 * push, bob);
    const wristAt = at(wrist, 25 * push + 12 * sin(a), -26 * push);
    rotate(art.spirits, body, pivot, angle, 0, bob);
    bone(art.spirits, foot, heel, toe, heelAt, toeAt);
    bone(art.spirits, calf, knee, heel, kneeAt, heelAt);
    bone(art.spirits, thigh, hip, knee, back, kneeAt);
    p.save();
    p.translate(chin[0], chin[1] + bob + (chin[0] - pivot[0]) * angle);
    p.scale(1.02 + 0.038 * sin(a), 1.04 + 0.065 * sin(a));
    p.translate(-chin[0], -chin[1]);
    draw(art.spirits, sac);
    light(...chin, king ? 97 : 84, king ? '#ffba31' : '#2bfaff', 0.46 + 0.18 * sin(a));
    p.restore();
    rotate(art.spirits, paw, wrist, -0.41 * push, wristAt[0] - wrist[0], wristAt[1] - wrist[1]);
    bone(art.spirits, arm, shoulder, elbow, shoulderAt, elbowAt);
    bone(art.spirits, forearm, elbow, wrist, elbowAt, wristAt);
    light(eye[0], eye[1] + bob + angle * (eye[0] - pivot[0]), 36, '#ffbd30', 0.74);
  }
  const fur = unlit(art.mammals),
    chitin = unlit(art.arthropods);
  for (let id = 0; id < 20; id++) {
    for (let k = 0; k < 16; k++)
      cell(k, id, () => {
        if (beasts[id]) mammal(id, k / 16, fur);
        else if (shells[id]) crawl(id, k / 16, chitin);
        else if (id === 4 || id === 14) flight(id, k / 16);
        else if (id === 5 || id === 15) snail(id, k / 16);
        else toad(id, k / 16);
      });
  }
};
