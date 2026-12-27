/**
 * 로그인 쿠키는 Secure라 https에서만 읽힌다
 * @jest-environment-options {"url": "https://localhost/Schedule/1"}
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import InviteModal from '@/components/Feature/Schedule/InviteModal';
import {
  fetchScheduleAttendees,
  updatePermission,
} from '@/apis/Schedule/attendeeApi';
import saveLocalContent from '@/utils/saveLocalContent';

jest.mock('next/navigation', () => ({
  useParams: () => ({ scheduleId: '1' }),
  useRouter: () => ({}),
}));
jest.mock('next/image', () => ({ __esModule: true, default: () => null }));
jest.mock('@/apis/Schedule/attendeeApi', () => ({
  fetchScheduleAttendees: jest.fn(),
  updatePermission: jest.fn(async () => ({ success: true })),
}));

const attendees = [
  { attendeeId: 1, nickname: '작성자', role: 'AUTHOR', permission: 'ALL' },
  { attendeeId: 2, nickname: '참석자', role: 'GUEST', permission: 'READ' },
].map((user) => ({ ...user, email: user.nickname, profileUrl: '/a.png' }));

const openMenuAs = async (nickname: string) => {
  saveLocalContent().setEncryptedCookie('nickname', nickname);
  (fetchScheduleAttendees as jest.Mock).mockResolvedValue({
    success: true,
    data: attendees,
  });
  await act(async () => {
    render(<InviteModal isOpen onClose={() => {}} />);
  });
  fireEvent.click(screen.getByRole('button', { name: /읽기 허용/ }));
};
const choose = (label: string) =>
  act(async () => {
    fireEvent.click(screen.getByText(label, { selector: 'strong' }));
  });

beforeEach(() => jest.clearAllMocks());

it('참석자가 자기 권한을 다시 누르면 요청 없이 메뉴만 닫힌다', async () => {
  await openMenuAs('참석자');
  await choose('읽기 허용');
  expect(updatePermission).not.toHaveBeenCalled();
  expect(screen.queryByText('일정나가기')).toBeNull();
});

it('작성자가 다른 권한을 고르면 변경을 요청한다', async () => {
  await openMenuAs('작성자');
  await choose('채팅 허용');
  expect(updatePermission).toHaveBeenCalledWith(1, 2, 'CHAT');
});
