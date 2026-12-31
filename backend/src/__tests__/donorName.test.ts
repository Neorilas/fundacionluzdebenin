import { describe, it, expect } from 'vitest';
import { cleanFullName, extractConcept, fullNamesByDni } from '../lib/donorName';

describe('cleanFullName', () => {
  it('fixes names written in a single case, keeping particles in lowercase', () => {
    expect(cleanFullName('MARIA AMPARO RUIZ GARCIA')).toBe('Maria Amparo Ruiz Garcia');
    expect(cleanFullName('  josé   de la peña-ruiz ')).toBe('José de la Peña-Ruiz');
  });
  it('respects names that already mix cases', () => {
    expect(cleanFullName('Maria Iglesias de Ussel')).toBe('Maria Iglesias de Ussel');
  });
  it('discards a single word, empty or missing names', () => {
    for (const raw of ['Ana', ' ', '', null, undefined]) expect(cleanFullName(raw)).toBeNull();
  });
});

describe('extractConcept', () => {
  it('keeps only what is not the donor name', () => {
    expect(extractConcept('Javier Ruiz para Madres abandonadas', 'Francisco Javier Ruiz Gil')).toBe('para Madres abandonadas');
    expect(extractConcept('Javier Ruiz apadrina a Nina', 'Javier Ruiz')).toBe('apadrina a Nina');
  });
  it('is empty when the donor typed just their name, whatever the case or accents', () => {
    expect(extractConcept('TOMAS', 'Tomás López')).toBeNull();
    expect(extractConcept('Ana Ruíz ', 'Ana Ruiz Gil')).toBeNull();
  });
  it('is empty without a full name, because the typed text is shown as the name', () => {
    expect(extractConcept('Sara para orfanato', null)).toBeNull();
  });
  it('keeps another name typed by the cardholder', () => {
    expect(extractConcept('Empresa SL', 'Ana Ruiz')).toBe('Empresa SL');
  });
});

describe('fullNamesByDni', () => {
  it('uses the longest name of the same DNI and never mixes people', () => {
    const nameOf = fullNamesByDni([
      { donorDni: '1A', donorFullName: 'Javier Ruiz' },
      { donorDni: ' 1a', donorFullName: 'Francisco Javier Ruiz Gil' },
      { donorDni: null, donorFullName: 'Persona Sin Dni Conocido' },
    ]);
    expect(nameOf({ donorDni: '1A', donorFullName: 'Javier Ruiz' })).toBe('Francisco Javier Ruiz Gil');
    expect(nameOf({ donorDni: '2B', donorFullName: null })).toBeNull();
    expect(nameOf({ donorDni: null, donorFullName: 'Eva Gil' })).toBe('Eva Gil');
  });
});
