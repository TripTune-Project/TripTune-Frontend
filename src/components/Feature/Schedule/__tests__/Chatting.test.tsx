/**
 * 로그인 쿠키는 Secure라 https에서만 읽힌다
 * @jest-environment-options {"url": "https://localhost/Schedule/1"}
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import Cookies from 'js-cookie';
import Chatting from '@/components/Feature/Schedule/Chatting';
import { fetchScheduleChats } from '@/apis/Schedule/chatApi';
import { fetchScheduleAttendees } from '@/apis/Schedule/attendeeApi';
import { ApiError } from '@/apis/api';
import { ChatMessage } from '@/types/scheduleType';

jest.mock('next/navigation', () => ({
  useParams: () => ({ scheduleId: '1' }),
}));
jest.mock('next/image', () => ({ __esModule: true, default: () => null }));
jest.mock('@/apis/Schedule/chatApi', () => ({ fetchScheduleChats: jest.fn() }));
jest.mock('@/apis/Schedule/attendeeApi', () => ({
  fetchScheduleAttendees: jest.fn(),
}));

// 연결을 직접 붙이고 끊는 가짜 STOMP 클라이언트
let clients: any[] = [];
jest.mock('@stomp/stompjs', () => ({
  Client: jest.fn().mockImplementation((config) => {
    const client = {
      ...config,
      subscriptions: {} as Record<string, (message: { body: string }) => void>,
      activate: jest.fn(),
      deactivate: jest.fn(),
      subscribe: (topic: string, callback: () => void) => {
        client.subscriptions[topic] = callback;
      },
      connect: async () => {
        await client.beforeConnect();
        client.onConnect();
      },
    };
    clients.push(client);
    return client;
  }),
}));

const chat = (id: number): ChatMessage => ({
  messageId: `m${id}`,
  nickname: 'friend',
  profileUrl: '',
  message: `메시지 ${id}`,
  // 서버는 시각의 끝자리 0을 빼고 보낸다
  timestamp: new Date(Date.UTC(2026, 11, 24, 0, id)).toISOString().slice(0, 19),
});

// 서버의 채팅: 1번부터 count번까지, 최신순으로 20개씩 나눠 준다
let count = 0;
const range = (from: number, to: number) =>
  Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
const shownIds = () =>
  screen
    .queryAllByText(/^메시지 \d+$/)
    .map(({ textContent }) => Number(textContent?.replace('메시지 ', '')));

describe('채팅', () => {
  beforeEach(() => {
    clients = [];
    Cookies.set('accessToken', 'old');
    (fetchScheduleAttendees as jest.Mock).mockReset().mockResolvedValue({});
    (fetchScheduleChats as jest.Mock).mockImplementation(async (_id, page) => {
      const to = count - (page - 1) * 20;
      return {
        success: true,
        data: {
          totalPages: Math.ceil(count / 20),
          pageSize: 20,
          content: range(Math.max(1, to - 19), to).map(chat),
        },
      };
    });
  });

  const open = async () => {
    const onReconnect = jest.fn();
    const { container } = render(<Chatting onReconnect={onReconnect} />);
    await act(async () => {});
    await act(() => clients[0].connect());
    const receive = (id: number) =>
      act(() => {
        count = id;
        // 저장하기 전의 메시지라 messageId가 비어 있고, 시각이 더 잘다
        clients[0].subscriptions['/sub/schedules/1/chats']({
          body: JSON.stringify({
            ...chat(id),
            messageId: null,
            timestamp: `${chat(id).timestamp}.000456789`,
          }),
        });
      });
    const scrollToTop = () =>
      act(async () => {
        fireEvent.scroll(container.querySelector('.messageContainer')!);
      });
    return { onReconnect, receive, scrollToTop };
  };

  // 서버의 답을 붙잡아 두었다가 정한 순서로 보낸다 (안쪽 배열은 화면을 다시 그리기 전에 한꺼번에)
  const holdAnswers = () => {
    const answers: (() => void)[] = [];
    const chats = fetchScheduleChats as jest.Mock;
    const respond = chats.getMockImplementation()!;
    chats.mockImplementation(async (scheduleId, page) => {
      const response = await respond(scheduleId, page);
      await new Promise<void>((resolve) => answers.push(resolve));
      return response;
    });
    return async (order: (number | number[])[]) => {
      for (const indexes of order)
        await act(async () => [indexes].flat().forEach((i) => answers[i]()));
      chats.mockImplementation(respond);
    };
  };

  it('새 메시지가 온 뒤 이전 메시지를 불러와도 겹치거나 빠지지 않는다', async () => {
    count = 50;
    const { receive, scrollToTop } = await open();
    expect(shownIds()).toEqual(range(31, 50));

    range(51, 75).forEach(receive); // 한 페이지(20개)보다 많이 온다
    await scrollToTop();
    expect(shownIds()).toEqual(range(16, 75));
    await scrollToTop();
    expect(shownIds()).toEqual(range(1, 75));

    (fetchScheduleChats as jest.Mock).mockClear();
    await scrollToTop(); // 더 불러올 것이 없다
    expect(fetchScheduleChats).not.toHaveBeenCalled();
    expect(clients).toHaveLength(1); // 연결은 하나만 만든다
  });

  it('실시간으로 받지 못한 메시지가 있어도 이전 메시지를 끝까지 불러온다', async () => {
    count = 50;
    const { scrollToTop } = await open();
    count = 51; // 처음 불러온 뒤 연결되기 전에 온 메시지
    await scrollToTop();
    await scrollToTop();
    expect(shownIds()).toEqual(range(1, 50));
  });

  it.each<[string, (number | number[])[]]>([
    ['먼저', [0, 1]],
    ['나중에', [1, 0]],
    ['바로 뒤에', [[1, 0]]],
  ])(
    '이전 메시지를 기다리는 사이에 최신 페이지부터 다시 채워도 가운데가 비지 않는다 (이전 메시지가 %s 도착)',
    async (_when, order) => {
      count = 60;
      const { scrollToTop } = await open();
      const answerInOrder = holdAnswers();
      await scrollToTop();
      count = 90; // 끊긴 사이에 한 페이지 넘게 왔다
      await act(() => clients[0].connect());
      await answerInOrder(order);

      for (let i = 0; i < 4; i++) await scrollToTop();
      expect(shownIds()).toEqual(range(1, 90));
    }
  );

  it('두 번 다시 연결됐을 때 앞 요청의 답이 늦게 와도 가운데가 비지 않는다', async () => {
    count = 45;
    const { scrollToTop } = await open();
    const answerInOrder = holdAnswers();
    count = 50;
    await act(() => clients[0].connect());
    count = 81;
    await act(() => clients[0].connect());
    await answerInOrder([1, 0]);

    for (let i = 0; i < 4; i++) await scrollToTop();
    expect(shownIds()).toEqual(range(1, 81));
  });

  it('서버가 앞 요청을 뒤 요청보다 늦게 처리해도 가운데가 비지 않는다', async () => {
    count = 48;
    const { receive } = await open();
    const chats = fetchScheduleChats as jest.Mock;
    const respond = chats.getMockImplementation()!;
    let handleFirst = () => {};
    chats.mockImplementationOnce(async (...request) => {
      await new Promise<void>((resolve) => (handleFirst = resolve));
      return respond(...request);
    });
    count = 82;
    await act(() => clients[0].connect());
    const answerInOrder = holdAnswers();
    await act(() => clients[0].connect()); // 이 요청은 바로 처리되지만(63~82) 답이 늦게 온다
    range(83, 138).forEach(receive);
    await act(async () => handleFirst());
    await answerInOrder([0]);
    expect(shownIds()).toEqual(range(119, 138));
  });

  it('놓친 메시지를 불러오기 전에 새 메시지가 한 페이지 넘게 와도 가운데가 비지 않는다', async () => {
    count = 50;
    const { receive, scrollToTop } = await open();
    const answerInOrder = holdAnswers();
    count = 55; // 51~55를 놓쳤다
    await act(() => clients[0].connect());
    range(56, 75).forEach(receive);
    await act(() => clients[0].connect());
    await answerInOrder([1, 0]);

    for (let i = 0; i < 4; i++) await scrollToTop();
    expect(shownIds()).toEqual(range(1, 75));
  });

  it('다시 연결되면 갱신한 토큰으로 붙어, 놓친 메시지를 불러온다', async () => {
    count = 50;
    const { onReconnect, receive } = await open();
    expect(clients[0].connectHeaders.Authorization).toBe('Bearer old');
    expect(onReconnect).not.toHaveBeenCalled();

    range(51, 75).forEach(receive);
    count = 78; // 76~78을 놓쳤다
    // 토큰이 필요한 요청을 보내면 api.ts가 만료된 토큰을 갱신한다
    (fetchScheduleAttendees as jest.Mock).mockImplementation(async () => {
      Cookies.set('accessToken', 'new');
      return {};
    });
    await act(() => clients[0].connect());
    expect(clients[0].connectHeaders.Authorization).toBe('Bearer new');
    expect(onReconnect).toHaveBeenCalledTimes(1);
    expect(shownIds()).toEqual(range(31, 78));
  });

  it.each([1, 20])(
    '처음에 불러오지 못했으면 다시 연결됐을 때 지난 메시지까지 불러온다 (그사이 새 메시지 %i개)',
    async (received) => {
      count = 50;
      (fetchScheduleChats as jest.Mock).mockRejectedValueOnce(
        new ApiError('서버가 알려 준 이유', 403)
      );
      const { receive, scrollToTop } = await open();
      expect(screen.getByText('서버가 알려 준 이유')).toBeInTheDocument();
      range(51, 50 + received).forEach(receive);
      expect(shownIds()).toEqual(range(51, 50 + received));

      await act(() => clients[0].connect());
      expect(shownIds()).toEqual(range(31 + received, 50 + received));
      for (let i = 0; i < 4; i++) await scrollToTop();
      expect(shownIds()).toEqual(range(1, 50 + received));
    }
  );

  it('한 페이지 넘게 놓쳤으면 최신 메시지부터 보여 주고, 이전 메시지를 이어서 불러온다', async () => {
    count = 50;
    const { scrollToTop } = await open();

    count = 90;
    await act(() => clients[0].connect());
    expect(shownIds()).toEqual(range(71, 90)); // 51~70이 빠진 채 이어 붙이지 않는다
    await scrollToTop();
    expect(shownIds()).toEqual(range(51, 90));
  });
});
