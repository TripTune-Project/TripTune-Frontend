import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Client } from '@stomp/stompjs';
import { fetchScheduleChats } from '@/apis/Schedule/chatApi';
import { fetchScheduleAttendees } from '@/apis/Schedule/attendeeApi';
import styles from '@/styles/Schedule.module.css';
import Image from 'next/image';
import DataLoading from '@/components/Common/DataLoading';
import { ChatMessage, ScheduleEvent } from '@/types/scheduleType';
import { useTravelStore } from '@/store/scheduleStore';
import { useParams } from 'next/navigation';
import { ApiError } from '@/apis/api';
import saveLocalContent from '@/utils/saveLocalContent';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import Cookies from 'js-cookie';

/**
 * 날짜 포맷팅 함수
 * YYYY년 M월 D일 요일 형식으로 날짜를 변환
 *
 * @param timestamp ISO 형식의 날짜 문자열
 * @returns 포맷된 날짜 문자열
 */
const formatDate = (timestamp: string) => {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const dayOfWeek = [
    '일요일',
    '월요일',
    '화요일',
    '수요일',
    '목요일',
    '금요일',
    '토요일',
  ][date.getDay()];
  return `${year}년 ${month}월 ${day}일 ${dayOfWeek}`;
};

/**
 * 시간 포맷팅 함수
 * '오전/오후 H:MM' 형식으로 시간을 변환
 *
 * @param timestamp ISO 형식의 날짜 문자열
 * @returns 포맷된 시간 문자열
 */
const formatTimestamp = (timestamp: string) => {
  const date = new Date(timestamp);
  const hours = date.getHours();
  const minutes = date.getMinutes().toString().padStart(2, '0');
  const ampm = hours >= 12 ? '오후' : '오전';
  const formattedHours = hours % 12 || 12;
  return `${ampm} ${formattedHours}:${minutes}`;
};

/**
 * 같은 메시지인지 가리는 값
 * 실시간으로 받은 메시지는 messageId가 비어 있어, 보낸 시각과 내용으로 가린다.
 * 저장된 시각은 1/1000초까지라, 더 잘게 오는 실시간 메시지의 시각도 거기까지만 읽는다
 */
const chatKey = ({ timestamp, message }: ChatMessage) =>
  `${new Date(timestamp.replace(/(\.\d{3})\d+/, '$1')).getTime()} ${message}`;

/**
 * 메시지를 합쳐 시간순으로 정렬한다
 * 새 메시지가 오면 서버의 페이지가 밀려 이미 받은 메시지를 또 받으므로, 같은 메시지는 하나만 남긴다
 */
const mergeMessages = (messages: ChatMessage[], incoming: ChatMessage[]) =>
  Array.from(
    new Map(
      [...messages, ...incoming].map((chat) => [chatKey(chat), chat])
    ).values()
  ).sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

/**
 * Chatting 컴포넌트 Props 인터페이스
 */
interface ChattingProps {
  onError?: (error: string) => void;
  onEvent?: (event: ScheduleEvent) => void; // 일정 이벤트 수신 시
  onReconnect?: () => void; // 끊겼다가 다시 연결됐을 때
}

/**
 * Chatting 컴포넌트 - 일정 관련 그룹 채팅 기능 구현
 * 주요 기능:
 * - WebSocket을 통한 실시간 채팅
 * - 채팅 메시지 히스토리 로드 및 페이지네이션
 * - 메시지 전송 및 표시
 *
 * @param {ChattingProps} props - 컴포넌트 props
 * @returns {JSX.Element} 채팅 컴포넌트
 */
const Chatting = ({ onError, onEvent, onReconnect }: ChattingProps) => {
  // useParams의 반환 타입을 업데이트
  const params = useParams();
  const scheduleId = params?.scheduleId as string;
  const { getDecryptedCookie } = saveLocalContent();
  const userNickname = getDecryptedCookie('nickname');

  // WebSocket 클라이언트 참조
  const clientRef = useRef<Client | null>(null);
  // 채팅 컨테이너 DOM 참조
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // 상태 관리
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState('');
  // 마지막으로 받은 페이지, 서버의 한 페이지 크기, 아직 받지 않은 이전 메시지가 있는지
  const [paging, setPaging] = useState({
    page: 1,
    pageSize: 1,
    hasOlder: false,
  });
  const [loading, setLoading] = useState(false);
  // 권한을 모르면 막지 않는다 (최종 판단은 서버)
  const [canChat, setCanChat] = useState(true);

  // WebSocket 브로커 URL
  const brokerUrl = process.env.NEXT_PUBLIC_BROKER_URL;

  // Snackbar 상태 관리
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [alertSeverity, setAlertSeverity] = useState<
    'success' | 'error' | 'warning' | 'info'
  >('info');

  /**
   * 알림창 닫기 핸들러
   */
  const handleAlertClose = (
    event?: React.SyntheticEvent | Event,
    reason?: string
  ) => {
    if (reason === 'clickaway') return;
    setAlertOpen(false);
  };

  // 첫 메시지 로드 후 맨 아래(최신 메시지)로 스크롤해야 하는지 여부
  const scrollToBottomRef = useRef(false);

  // 메시지가 실제로 그려진 뒤에 스크롤해야 scrollHeight가 반영된다
  useLayoutEffect(() => {
    const container = chatContainerRef.current;
    if (!scrollToBottomRef.current || !container) return;
    scrollToBottomRef.current = false;
    container.scrollTop = container.scrollHeight;
  }, [messages]);

  // 최신 onEvent와 메시지를 연결 콜백에서 쓰기 위해 ref로 보관 (재연결 방지)
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const attendeesUpdatedAt = useTravelStore(
    (state) => state.attendeesUpdatedAt
  );

  // 내 권한 확인: 작성자이거나 ALL·CHAT 권한일 때만 채팅 가능
  // 참석자 변경 이벤트(권한 수정 등)가 오면 다시 확인한다
  useEffect(() => {
    fetchScheduleAttendees(Number(scheduleId))
      .then((response) => {
        const me = response.data?.find(
          (attendee) => attendee.nickname === userNickname
        );
        if (!me) return;
        setCanChat(
          me.role === 'AUTHOR' ||
            me.permission === 'ALL' ||
            me.permission === 'CHAT'
        );
      })
      .catch(() => {});
  }, [scheduleId, userNickname, attendeesUpdatedAt]);

  // 최신 메시지 로드 및 WebSocket 연결 설정
  useEffect(() => {
    let isMounted = true;
    let connectAttempts = 0;
    let loadCount = 0;
    let shownNewest = ''; // 화면에 반영한 최신 페이지의 마지막 메시지 시각
    // 놓친 메시지를 다 불러올 때까지(마지막 요청이 성공할 때까지) 기준으로 삼는, 끊기기 전에 보이던 메시지.
    // 그 뒤에 실시간으로 받은 메시지까지 넣으면, 빈 곳이 있는데도 이어진 것으로 보인다
    let shownBeforeGap: ChatMessage[] | null = null;

    // 이전 메시지를 읽는 중에 남의 메시지로 끌려 내려가지 않도록, 맨 아래 근처를 보고 있을 때만 따라 내려간다
    const isNearBottom = () => {
      const container = chatContainerRef.current;
      return (
        !!container &&
        container.scrollHeight - container.scrollTop - container.clientHeight <
          100
      );
    };

    /**
     * 최신 메시지 한 페이지 로드 함수 (처음 열 때, 끊겼다가 다시 연결됐을 때)
     */
    const loadLatestMessages = async () => {
      const load = ++loadCount;
      const shown = (shownBeforeGap ??= messagesRef.current);

      try {
        const response = await fetchScheduleChats(Number(scheduleId), 1);
        if (!isMounted) return;

        if (response.success) {
          if (load === loadCount) shownBeforeGap = null;
          const { content, totalPages, pageSize } = response.data;
          // 이미 보여 준 페이지보다 새것이 없으면 버린다. 늦게 온 답을 붙이면 가운데가 빈다
          const newest = content[content.length - 1]?.timestamp ?? '';
          if (newest <= shownNewest) return;
          shownNewest = newest;
          // 한 페이지 넘게 놓쳤으면 가운데가 비므로, 그 앞의 메시지는 버리고 최신 페이지부터 보여 준다
          const isContinuous = shown.some(
            (chat) => chatKey(chat) === chatKey(content[0])
          );
          if (!isContinuous) {
            // 화면을 다시 그리기 전에 이전 메시지의 답이 와도 버리도록 바로 알린다
            messagesRef.current = content;
            setPaging({ page: 1, pageSize, hasOlder: totalPages > 1 });
          }
          if (!isContinuous || isNearBottom()) scrollToBottomRef.current = true;
          setMessages((prev) => {
            const merged = mergeMessages(prev, content);
            return isContinuous
              ? merged
              : merged.slice(Math.max(0, merged.indexOf(content[0])));
          });
        } else if (load === loadCount) {
          setAlertMessage(response.message as string);
          setAlertSeverity('error');
          setAlertOpen(true);
          onError?.(response.message as string);
        }
      } catch (error) {
        // 뒤에 보낸 요청이 있으면 그 결과를 따른다
        if (!isMounted || load < loadCount) return;
        console.error('메시지 로드 실패:', error);
        // 서버가 알려 준 이유(내보내져 볼 수 없는 일정 등)가 있으면 그대로 보여 준다
        const errorMessage =
          error instanceof ApiError
            ? error.message
            : '메시지 로드에 실패했습니다.';
        setAlertMessage(errorMessage);
        setAlertSeverity('error');
        setAlertOpen(true);
        onError?.(errorMessage);
      }
    };

    // STOMP WebSocket 클라이언트 설정
    const setupWebSocket = () => {
      const stompClient = new Client({
        brokerURL: brokerUrl,
        // 다시 연결할 때는 토큰이 만료됐을 수 있다. 토큰이 필요한 요청을 먼저 보내면 api.ts가 갱신한다
        beforeConnect: async () => {
          if (connectAttempts++ > 0) {
            await fetchScheduleAttendees(Number(scheduleId)).catch(() => {});
          }
          stompClient.connectHeaders = {
            Authorization: `Bearer ${Cookies.get('accessToken')}`,
          };
        },
        reconnectDelay: 5000,
        heartbeatIncoming: 4000,
        heartbeatOutgoing: 4000,
        onConnect: () => {
          if (!isMounted) return;

          stompClient.subscribe(
            `/sub/schedules/${scheduleId}/chats`,
            (message) => {
              if (!isMounted) return;
              const newMessage: ChatMessage = JSON.parse(message.body);
              if (newMessage.nickname === userNickname || isNearBottom()) {
                scrollToBottomRef.current = true;
              }
              setMessages((prev) => mergeMessages(prev, [newMessage]));
            }
          );

          // 일정 이벤트 구독 (참석자·일정·여행 루트 변경)
          stompClient.subscribe(
            `/sub/schedules/${scheduleId}/events`,
            (message) => {
              if (!isMounted) return;
              onEventRef.current?.(JSON.parse(message.body));
            }
          );

          // 에러 메시지 구독
          stompClient.subscribe('/user/queue/errors', (message) => {
            if (!isMounted) return;
            const errorMessage = JSON.parse(message.body);
            setAlertMessage(errorMessage.message);
            setAlertSeverity('error');
            setAlertOpen(true);
          });

          // 끊긴 사이에 온 메시지와 이벤트는 다시 오지 않으므로 서버에서 불러온다
          // ponytail: 처음 불러온 뒤 처음 연결될 때까지의 짧은 틈은 확인하지 않는다 (확인하면 열 때마다 요청이 두 배가 된다)
          if (connectAttempts > 1) {
            loadLatestMessages();
            onReconnect?.();
          }
        },
        onStompError: (frame) => {
          if (!isMounted) return;
          setAlertMessage(
            frame.headers['message'] || 'STOMP 에러가 발생했습니다.'
          );
          setAlertSeverity('error');
          setAlertOpen(true);
        },
      });

      // WebSocket 연결 활성화
      stompClient.activate();
      clientRef.current = stompClient;
    };

    // 컴포넌트 언마운트 시 연결 해제
    loadLatestMessages();
    setupWebSocket();

    return () => {
      isMounted = false;
      clientRef.current?.deactivate();
    };
  }, [scheduleId]);

  /**
   * 추가 메시지 로드 함수
   * 스크롤이 상단에 도달했을 때 이전 메시지를 더 로드
   */
  const loadNextMessages = async () => {
    if (loading || !paging.hasOlder) return;
    setLoading(true);

    const previousScrollHeight = chatContainerRef.current?.scrollHeight || 0;

    try {
      // 새 메시지가 오면 서버의 페이지가 밀리므로, 지금까지 받은 개수로 다음 페이지를 계산한다
      // (놓친 메시지가 있으면 개수가 모자라 같은 페이지를 되풀이하므로, 적어도 받은 페이지의 다음이다)
      const nextPage =
        Math.max(paging.page, Math.floor(messages.length / paging.pageSize)) +
        1;
      const response = await fetchScheduleChats(Number(scheduleId), nextPage);
      // 기다리는 사이에 최신 페이지부터 다시 채웠으면 이어지지 않으므로 버린다
      if (messagesRef.current[0]?.messageId !== messages[0]?.messageId) return;

      if (response.success) {
        const { content, totalPages, pageSize } = response.data;
        setMessages((prev) => mergeMessages(prev, content));
        setPaging({
          page: nextPage,
          pageSize,
          hasOlder: nextPage < totalPages,
        });

        // 스크롤 위치 조정
        setTimeout(() => {
          if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop =
              chatContainerRef.current.scrollHeight - previousScrollHeight;
          }
        }, 0);
      } else {
        setAlertMessage(response.message as string);
        setAlertSeverity('error');
        setAlertOpen(true);
        onError?.(response.message as string);
      }
    } catch (error) {
      console.error('다음 메시지 로드 실패:', error);
      setAlertMessage('다음 메시지 로드에 실패했습니다.');
      setAlertSeverity('error');
      setAlertOpen(true);
      onError?.('다음 메시지 로드에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  /**
   * 스크롤 이벤트 핸들러
   * 스크롤이 상단에 도달하면 추가 메시지 로드
   */
  const handleScroll = () => {
    const container = chatContainerRef.current;
    if (
      container &&
      typeof container.scrollTop === 'number' &&
      container.scrollTop <= 10
    ) {
      loadNextMessages();
    }
  };

  /**
   * 메시지 전송 핸들러
   * 입력된 메시지를 WebSocket을 통해 전송
   */
  const handleSendMessage = () => {
    const messageLines = message.split('\n').length;
    if (messageLines > 3 || message.length > 1000) {
      setAlertMessage('메시지는 3줄 이하 및 1000자 이하로 작성하세요.');
      setAlertSeverity('warning');
      setAlertOpen(true);
      return;
    }

    if (!canChat || !message.trim()) return;

    if (!clientRef.current?.connected) {
      setAlertMessage(
        '채팅에 연결되어 있지 않습니다. 채팅 권한이 없거나 연결이 끊겼습니다.'
      );
      setAlertSeverity('warning');
      setAlertOpen(true);
      return;
    }

    try {
      clientRef.current.publish({
        destination: '/pub/chats',
        body: JSON.stringify({
          scheduleId,
          nickname: userNickname,
          message,
        }),
      });
      setMessage('');
    } catch (error) {
      console.error('[메시지 전송 오류]', error);
      setAlertMessage('메시지 전송에 실패했습니다.');
      setAlertSeverity('error');
      setAlertOpen(true);
      onError?.('메시지 전송에 실패했습니다.');
    }
  };

  return (
    <div className={styles.chatContainer}>
      <div className={styles.chatHeader}>그룹채팅</div>
      <div
        className={styles.messageContainer}
        ref={chatContainerRef}
        onScroll={handleScroll}
      >
        {messages.map((msg, index) => {
          const showDate =
            index === 0 ||
            formatDate(messages[index - 1].timestamp) !==
              formatDate(msg.timestamp);
          return (
            <div key={chatKey(msg)} className={styles.userMessages}>
              {/* 날짜가 바뀌면 날짜 구분선 표시 */}
              {showDate && (
                <div className={styles.dateSeparator}>
                  <hr className={styles.dateHr} />
                  <span className={styles.dateText}>
                    {formatDate(msg.timestamp)}
                  </span>
                  <hr className={styles.dateHr} />
                </div>
              )}
              {/* 다른 사용자 메시지일 경우 사용자 정보 표시 */}
              {msg.nickname !== userNickname && (
                <div className={styles.userInfo}>
                  <Image
                    src={msg.profileUrl}
                    alt={`${msg.nickname} 프로필`}
                    width={40}
                    height={40}
                    className={styles.profileImage}
                  />
                  <span className={styles.nickname}>{msg.nickname}</span>
                </div>
              )}
              {/* 채팅 메시지 표시 */}
              <div
                className={
                  msg.nickname === userNickname
                    ? styles.messageWithTimeRight
                    : styles.messageWithTimeLeft
                }
              >
                {msg.nickname === userNickname && (
                  <span className={styles.timestamp}>
                    {formatTimestamp(msg.timestamp)}
                  </span>
                )}
                <div
                  className={
                    msg.nickname === userNickname
                      ? styles.receiveMessage
                      : styles.sentMessage
                  }
                >
                  <span>{msg.message}</span>
                </div>
                {msg.nickname !== userNickname && (
                  <span className={styles.timestamp}>
                    {formatTimestamp(msg.timestamp)}
                  </span>
                )}
              </div>
            </div>
          );
        })}
        {loading && <DataLoading />}
      </div>
      {/* 메시지 입력 영역 */}
      <div className={styles.inputContainer}>
        <input
          type='text'
          value={message}
          className={styles.messageInput}
          disabled={!canChat}
          onChange={(e) => {
            const newMessage = e.target.value;
            const messageLines = newMessage.split('\n').length;
            if (messageLines > 3 || newMessage.length > 1000) {
              setAlertMessage(
                '입력 제한: 메시지는 3줄 이하 및 1000자 이하로 작성하세요.'
              );
              setAlertSeverity('warning');
              setAlertOpen(true);
              return;
            }
            setMessage(newMessage);
          }}
          onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
          placeholder={
            canChat ? '메시지 (3줄·1000자까지)' : '채팅 권한이 없습니다.'
          }
        />
        <button
          onClick={handleSendMessage}
          className={styles.sendButton}
          disabled={!canChat}
        >
          전송
        </button>
      </div>
      {/* 알림 Snackbar */}
      <Snackbar
        open={alertOpen}
        autoHideDuration={3000}
        onClose={handleAlertClose}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={handleAlertClose}
          severity={alertSeverity}
          sx={{ width: '100%' }}
        >
          {alertMessage}
        </Alert>
      </Snackbar>
    </div>
  );
};

export default Chatting;
