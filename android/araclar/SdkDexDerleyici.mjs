import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

function enYeniAltDiziniBul(kokDizin, kontrolDosyasi) {
  if (!fs.existsSync(kokDizin)) return '';
  const adaylar = fs
    .readdirSync(kokDizin, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));

  for (const ad of adaylar) {
    const tamYol = path.join(kokDizin, ad, kontrolDosyasi);
    if (fs.existsSync(tamYol)) return tamYol;
  }
  return '';
}

function dizindekiDosyalariTopla(dizin, uzanti) {
  const sonuc = [];
  if (!fs.existsSync(dizin)) return sonuc;
  for (const oge of fs.readdirSync(dizin, { withFileTypes: true })) {
    const tam = path.join(dizin, oge.name);
    if (oge.isDirectory()) {
      sonuc.push(...dizindekiDosyalariTopla(tam, uzanti));
    } else if (oge.name.endsWith(uzanti)) {
      sonuc.push(tam);
    }
  }
  return sonuc;
}

export function sdkIleDexDerle({ sdkKok, javaKokDizini, geciciDizin }) {
  const androidJar = enYeniAltDiziniBul(path.join(sdkKok, 'platforms'), 'android.jar');
  const d8Araci = enYeniAltDiziniBul(path.join(sdkKok, 'build-tools'), 'd8');
  const javaDosyalari = dizindekiDosyalariTopla(javaKokDizini, '.java');

  if (!androidJar || !d8Araci || javaDosyalari.length === 0) {
    return null;
  }

  const lambdaStubJar = path.join(path.dirname(d8Araci), 'core-lambda-stubs.jar');
  const bootClasspath = fs.existsSync(lambdaStubJar)
    ? `${androidJar}${path.delimiter}${lambdaStubJar}`
    : androidJar;

  const sinifDizini = path.join(geciciDizin, 'siniflar');
  const dexDizini = path.join(geciciDizin, 'dex');
  fs.rmSync(geciciDizin, { recursive: true, force: true });
  fs.mkdirSync(sinifDizini, { recursive: true });
  fs.mkdirSync(dexDizini, { recursive: true });

  try {
    execFileSync(
      'javac',
      [
        '-source',
        '8',
        '-target',
        '8',
        '-Xlint:-options',
        '-encoding',
        'UTF-8',
        '-bootclasspath',
        bootClasspath,
        '-d',
        sinifDizini,
        ...javaDosyalari
      ],
      { stdio: 'inherit' }
    );

    const sinifDosyalari = dizindekiDosyalariTopla(sinifDizini, '.class');
    if (sinifDosyalari.length === 0) return null;

    execFileSync(
      d8Araci,
      ['--min-api', '24', '--lib', androidJar, '--output', dexDizini, ...sinifDosyalari],
      { stdio: 'inherit' }
    );

    const dexYolu = path.join(dexDizini, 'classes.dex');
    if (!fs.existsSync(dexYolu)) return null;
    return fs.readFileSync(dexYolu);
  } finally {
    fs.rmSync(geciciDizin, { recursive: true, force: true });
  }
}
