import { validatePassword } from '@/utils/validation';

describe('비밀번호 규칙 (서버와 같아야 한다)', () => {
  it.each(['abcd123@', 'Aa1$!%*?&', 'abcdefghijk123!'])('%s: 통과', (value) => {
    expect(validatePassword(value)).toBe(true);
  });

  it.each([
    'abcd123#', // 서버가 받지 않는 특수문자
    'abcd123^!',
    'abcd1234', // 특수문자 없음
    'abcdefg!', // 숫자 없음
    '1234567!', // 영문 없음
    'abc123!', // 7자
    'abcdefghijkl123!', // 16자
  ])('%s: 거절', (value) => {
    expect(validatePassword(value)).toEqual(expect.any(String));
  });
});
