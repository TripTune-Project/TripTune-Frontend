'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import styles from '@/styles/Schedule.module.css';
import MainLogoImage from '../../../../public/assets/images/로고/triptuneLogo.png';
import ScheduleMake from '@/components/Feature/Schedule/ScheduleMake';
import SchedulePlacesMap from '@/components/Feature/Schedule/SchedulePlacesMap';
import Chatting from '@/components/Feature/Schedule/Chatting';
import InviteModal from '@/components/Feature/Schedule/InviteModal';
import {
  fetchScheduleDetail,
  updateExistingSchedule,
} from '@/apis/Schedule/scheduleApi';
import { fetchScheduleAttendees } from '@/apis/Schedule/attendeeApi';
import { fetchTravelRoute } from '@/apis/Schedule/locationRouteApi';
import saveLocalContent from '@/utils/saveLocalContent';
import { untilLeave, useTravelStore } from '@/store/scheduleStore';
import useAuth from '@/hooks/useAuth';
import useRunLater from '@/hooks/useRunLater';
import LoginModal from '@/components/Common/LoginModal';
import DataLoading from '@/components/Common/DataLoading';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import { Schedule, ScheduleEvent } from '@/types/scheduleType';
import { ApiError } from '@/apis/api';

// 모바일(767px 이하)에서 한 번에 하나씩 보여줄 영역. 더 넓은 화면에서는 탭 바가 숨겨진다
const PANEL_TABS = [
  { key: 'make', label: '일정' },
  { key: 'map', label: '지도' },
  { key: 'chat', label: '채팅' },
] as const;

type Panel = (typeof PANEL_TABS)[number]['key'];

/**
 * 일정 상세 페이지 컴포넌트
 * 특정 일정의 상세 정보를 보여주고 편집할 수 있는 페이지
 */
export default function ScheduleDetailPage() {
  // useParams의 반환 타입을 명시적으로 지정하여 타입 에러 해결
  const params = useParams();
  const scheduleId = params?.scheduleId as string;
  const router = useRouter();
  const runLater = useRunLater();

  const { isAuthenticated, isLoading } = useAuth();
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isLoadingData, setIsLoadingData] = useState(true);
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [alertMessage, setAlertMessage] = useState('');
  const [alertSeverity, setAlertSeverity] = useState<
    'error' | 'success' | 'info' | 'warning'
  >('error');
  const [isError, setIsError] = useState(false);
  const [panel, setPanel] = useState<Panel>('make');
  // 태블릿 세로(768~1023px)에서 채팅 서랍 열림 여부
  const [isChatOpen, setIsChatOpen] = useState(false);

  const {
    scheduleDetail,
    fetchScheduleDetailById,
    resetTravelRoute,
    setCanEdit,
    editDeniedAt,
    setScheduleDetail,
    onRouteEvent,
    routeError,
    attendeesUpdatedAt,
    notifyAttendeesUpdated,
  } = useTravelStore();

  // 내 참석자 ID: 내보내기 이벤트(ATTENDEE_REMOVED)가 나를 가리키는지 확인용
  const myAttendeeIdRef = useRef<number | null>(null);

  // 내 편집 권한 확인: 작성자이거나 ALL·EDIT 권한일 때만 편집 가능
  // 참석자 변경 이벤트(권한 수정 등)가 오면 다시 확인한다
  useEffect(() => {
    if (!scheduleId || !isAuthenticated) return;
    let isActive = true;
    const { getDecryptedCookie } = saveLocalContent();
    const userNickname = getDecryptedCookie('nickname');
    fetchScheduleAttendees(Number(scheduleId))
      .then((response) => {
        // 떠난 일정의 권한이 다음에 연 일정에 적용되지 않게 한다
        if (!isActive) return;
        const me = response.data?.find(
          (attendee) => attendee.nickname === userNickname
        );
        if (!me) return;
        myAttendeeIdRef.current = me.attendeeId;
        setCanEdit(
          me.role === 'AUTHOR' ||
            me.permission === 'ALL' ||
            me.permission === 'EDIT'
        );
      })
      .catch(() => {});
    return () => {
      isActive = false;
    };
  }, [isAuthenticated, scheduleId, setCanEdit, attendeesUpdatedAt]);

  // 가지고 있는 것보다 새 version일 때만 반영한다 (오래된 이벤트나 내가 저장해 이미 반영된 version은 무시)
  const applyNewerSchedule = (schedule: Schedule) => {
    const current = useTravelStore.getState().scheduleDetail;
    if ((schedule.scheduleVersion ?? -1) <= (current.scheduleVersion ?? -1))
      return;
    setScheduleDetail({ ...current, ...schedule });
  };

  // 일정 이벤트 처리 (/sub/schedules/{scheduleId}/events)
  const handleScheduleEvent = (event: ScheduleEvent) => {
    switch (event.eventType) {
      case 'SCHEDULE_UPDATED':
        applyNewerSchedule(event.data);
        return;
      case 'ROUTE_ADDED':
      case 'ROUTE_UPDATED':
      case 'ROUTE_DELETED':
        // 여행 루트는 페이징 데이터라 이벤트에 없으므로 재조회 (필요할 때만)
        onRouteEvent(Number(scheduleId), event.data.routeVersion);
        return;
      case 'ATTENDEE_REMOVED':
        // 내가 내보내졌으면 더 이상 일정 데이터를 볼 수 없으므로 안내 후 3초 뒤 일정 목록으로 이동
        if (event.data.attendeeId === myAttendeeIdRef.current) {
          setAlertMessage(event.message);
          setAlertSeverity('info');
          setAlertOpen(true);
          runLater(() => router.push('/Schedule'), 3000);
          return;
        }
      // falls through (다른 참석자가 내보내진 경우는 일반 참석자 이벤트와 같다)
      default:
        notifyAttendeesUpdated();
        setAlertMessage(event.message);
        setAlertSeverity('info');
        setAlertOpen(true);
    }
  };

  // 실시간 연결이 끊긴 사이의 이벤트는 다시 오지 않으므로, 다시 연결되면 바뀐 것이 있는지 서버에서 확인한다
  // (채팅은 Chatting이 불러온다)
  const handleReconnect = async () => {
    notifyAttendeesUpdated();
    try {
      const [schedule, route] = await untilLeave(
        Promise.all([
          fetchScheduleDetail(Number(scheduleId), 1),
          fetchTravelRoute(Number(scheduleId), 1),
        ])
      );
      applyNewerSchedule(schedule.data);
      onRouteEvent(Number(scheduleId), route.data.routeVersion);
    } catch (error) {
      console.error('다시 연결한 뒤 일정 조회 실패:', error);
      // 끊긴 사이에 내보내졌거나 일정이 삭제됐다: 내보내기 이벤트와 같이 처리한다
      if (error instanceof ApiError && error.status === 403) {
        setAlertMessage(error.message);
        setAlertSeverity('error');
        setAlertOpen(true);
        runLater(() => router.push('/Schedule'), 3000);
      }
    }
  };

  // 편집 권한 없이 편집을 시도하면 알림 표시
  useEffect(() => {
    if (!editDeniedAt) return;
    setAlertMessage('해당 일정에 편집 권한이 없는 사용자 입니다.');
    setAlertSeverity('error');
    setAlertOpen(true);
  }, [editDeniedAt]);

  // 여행 루트 추가·수정·삭제 실패(409 버전 충돌 포함) 알림. 최신 루트는 스토어가 다시 불러온다
  useEffect(() => {
    if (!routeError) return;
    setAlertMessage(routeError.message);
    setAlertSeverity('error');
    setAlertOpen(true);
  }, [routeError]);

  useEffect(() => {
    // 로그아웃 상태면 로그인 모달만 보여 준다
    if (!isAuthenticated) return;

    const fetchScheduleData = async () => {
      if (scheduleId) {
        try {
          setIsLoadingData(true);
          await fetchScheduleDetailById(scheduleId, 1);
          // 일정 데이터 로드 성공 후 채팅 데이터 로드 시작
          setIsChatLoading(true);
        } catch (error) {
          setIsError(true);
          setAlertMessage(
            error instanceof ApiError && error.status === 403
              ? error.message
              : '일정을 불러오는 중 오류가 발생했습니다.'
          );
          setAlertSeverity('error');
          setAlertOpen(true);
          // 메시지가 표시된 후 3초 뒤에 일정 목록으로 이동 (링크를 새 탭에서 열었으면 뒤로 갈 곳이 없다)
          runLater(() => router.replace('/Schedule'), 3000);
        } finally {
          setIsLoadingData(false);
        }
      }
    };

    fetchScheduleData();

    // 페이지를 떠날 때 여행 루트 데이터 초기화
    return () => {
      resetTravelRoute();
    };
  }, [
    isAuthenticated,
    scheduleId,
    fetchScheduleDetailById,
    router,
    runLater,
    resetTravelRoute,
  ]);

  useEffect(() => {
    // 페이지 진입 시 body 스크롤 막기
    document.body.style.overflow = 'hidden';
    return () => {
      // 페이지 벗어날 때 원복
      document.body.style.overflow = '';
    };
  }, []);

  // 공유 모달 열기/닫기 핸들러
  const handleShareClick = () => setIsInviteModalOpen(true);
  const handleCloseModal = () => setIsInviteModalOpen(false);

  // 알림창 닫기 핸들러
  const handleAlertClose = (
    event?: React.SyntheticEvent | Event,
    reason?: string
  ) => {
    if (reason === 'clickaway') return;
    setAlertOpen(false);
  };

  // 일정 저장 핸들러: 일정명·날짜만 저장 (여행 루트는 클릭할 때마다 따로 저장된다)
  const handleSaveSchedule = async () => {
    if (!scheduleDetail) return;

    const data = {
      scheduleVersion: scheduleDetail.scheduleVersion,
      scheduleName: scheduleDetail.scheduleName || '',
      startDate: scheduleDetail.startDate || '',
      endDate: scheduleDetail.endDate || '',
      scheduleId: Number(scheduleId),
    };

    try {
      const response = await untilLeave(updateExistingSchedule(data));
      if (response.success) {
        // 다음 저장의 충돌 확인을 위해 갱신된 version을 반영
        setScheduleDetail({
          ...useTravelStore.getState().scheduleDetail,
          scheduleVersion: response.data?.scheduleVersion,
        });
        // 저장 후에도 편집을 이어갈 수 있도록 페이지에 머문다
        setAlertMessage('일정이 저장되었습니다.');
        setAlertSeverity('success');
        setAlertOpen(true);
      } else {
        setAlertMessage(response.message || '일정 저장에 실패했습니다.');
        setAlertSeverity('error');
        setAlertOpen(true);
      }
    } catch (error) {
      setAlertMessage(
        error instanceof Error ? error.message : '일정 저장에 실패했습니다.'
      );
      setAlertSeverity('error');
      setAlertOpen(true);
      // 409: 다른 참석자가 먼저 저장해 scheduleVersion이 달라졌으면 최신 일정으로 교체
      if (error instanceof ApiError && error.status === 409) {
        await fetchScheduleDetailById(scheduleId, 1).catch(() => {});
      }
    }
  };

  // 알림 Snackbar (에러 화면과 일반 화면 모두에서 사용)
  const alertSnackbar = (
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
  );

  // 로딩 중일 때 로딩 화면 표시
  if (isLoading) {
    return (
      <div className={styles.pageLoading}>
        <DataLoading />
      </div>
    );
  }

  // 인증되지 않았을 때 로그인 모달 표시
  if (!isAuthenticated) {
    return <LoginModal />;
  }

  // 오류 발생 시 에러 화면 표시
  if (isError) {
    return <div className={styles.errorContainer}>{alertSnackbar}</div>;
  }

  // 데이터 로딩 중일 때 로딩 화면 표시
  if (isLoadingData) {
    return (
      <div className={styles.pageLoading}>
        <DataLoading />
      </div>
    );
  }

  return (
    <div className={styles.editorPage}>
      <header className={styles.header}>
        <ul className={styles.headerMenu}>
          <li>
            <Link href='/'>
              <Image
                src={MainLogoImage}
                alt='로고'
                width={141}
                height={52}
                priority
              />
            </Link>
          </li>
        </ul>
        {/* 태블릿 세로(768~1023px)에서만 보이는 채팅 서랍 버튼 (PC는 채팅 칸, 모바일은 채팅 탭) */}
        <button
          type='button'
          className={styles.chatToggleBtn}
          aria-expanded={isChatOpen}
          aria-controls='schedule-chat'
          onClick={() => setIsChatOpen((open) => !open)}
        >
          채팅
        </button>
        <button className={styles.scheduleShareBtn} onClick={handleShareClick}>
          공유
        </button>
        <button
          className={styles.scheduleUpdateBtn}
          onClick={handleSaveSchedule}
        >
          저장
        </button>
      </header>
      <div className={styles.panelTabs} role='tablist'>
        {PANEL_TABS.map(({ key, label }) => (
          <button
            key={key}
            type='button'
            role='tab'
            aria-selected={panel === key}
            className={styles.panelTab}
            onClick={() => setPanel(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <InviteModal isOpen={isInviteModalOpen} onClose={handleCloseModal} />
      {/* 탭에서 고르지 않은 영역도 언마운트하지 않고 CSS로만 숨긴다 (채팅이 일정 이벤트를 구독) */}
      <div
        className={styles.layoutContainer}
        data-panel={panel}
        data-chat={isChatOpen ? 'open' : 'closed'}
      >
        <div className={styles.leftSection}>
          <ScheduleMake initialTab='scheduleTravel' />
        </div>
        <div className={styles.centerSection}>
          <SchedulePlacesMap />
        </div>
        <div className={styles.rightSection} id='schedule-chat'>
          {isChatLoading ? (
            <Chatting
              onEvent={handleScheduleEvent}
              onReconnect={handleReconnect}
              onError={(error) => {
                setAlertMessage(error);
                setAlertSeverity('error');
                setAlertOpen(true);
              }}
            />
          ) : (
            <div className={styles.chatLoading}>
              <DataLoading />
            </div>
          )}
        </div>
      </div>
      {alertSnackbar}
    </div>
  );
}
