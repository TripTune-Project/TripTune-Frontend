/**
 * jsdom은 다른 페이지로 이동하지 못하므로, 같은 페이지의 #위치로 이동시켜 확인한다
 * @jest-environment-options {"url": "https://localhost/Login"}
 */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginForm from '@/components/Feature/Login/LoginForm';
import { loginUser } from '@/apis/Login/loginApi';

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('next/image', () => ({ __esModule: true, default: () => null }));
jest.mock('@/apis/Login/loginApi', () => ({ loginUser: jest.fn() }));

it('로그인하면 페이지를 새로 불러오고, 그때까지 버튼을 막는다', async () => {
  localStorage.setItem('redirectAfterLogin', '/Login#target');
  (loginUser as jest.Mock).mockResolvedValue({
    data: { accessToken: 'new', nickname: 'tester' },
  });
  render(<LoginForm />);
  // 간편 로그인을 누르다 말고 돌아와도, 이메일로 로그인하면 보던 페이지로 간다
  await userEvent.click(
    screen.getByRole('button', { name: '카카오로 시작하기' })
  );
  await userEvent.type(screen.getByPlaceholderText('이메일'), 'a@b.co');
  // 지금은 가입할 때 쓸 수 없는 특수문자여도 로그인은 된다
  await userEvent.type(screen.getByPlaceholderText('비밀번호'), 'abcd123#');
  const button = screen.getByRole('button', { name: '로그인' });

  await userEvent.click(button);
  expect(window.location.hash).toBe('#target');
  expect(button).toBeDisabled();
});
