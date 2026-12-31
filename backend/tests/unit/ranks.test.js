import { expect, it } from 'vitest';
import { readRanks, spearman } from '../../scripts/ranks.js';

it('compares two orders, and refuses a sheet with a gap or the same place twice', () => {
  expect(spearman([1, 2, 3, 4], [1, 2, 3, 4])).toBe(1);
  expect(spearman([1, 2, 3, 4], [4, 3, 2, 1])).toBe(-1);
  expect(spearman([1, 2, 3, 4], [2, 1, 3, 4])).toBeCloseTo(0.8);
  expect(readRanks('resume,rank\r\na.pdf,2\r\n"b, c.pdf",1\r\n', ['a.pdf', 'b, c.pdf'], 'x').get('b, c.pdf')).toBe(1);
  for (const sheet of ['a,1\nb,1', 'a,1\nb,3', 'a,1', 'a,1\nb,']) expect(() => readRanks(`resume,rank\n${sheet}`, ['a', 'b'], 'x')).toThrow('from 1 to 2');
});
