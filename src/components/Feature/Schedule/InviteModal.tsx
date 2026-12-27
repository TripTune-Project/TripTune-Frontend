import React, { useState, useEffect, useMemo } from 'react';
import Image from 'next/image';
import styled from 'styled-components';
import { Attendee } from '@/types/scheduleType';
import {
  fetchScheduleAttendees,
  leaveSchedule,
  quitSchedule,
  shareSchedule,
  updatePermission,
} from '@/apis/Schedule/attendeeApi';
import { useParams } from 'next/navigation';
import triptuneIcon from '../../../../public/assets/images/로고/triptuneIcon-removebg.png';
import saveLocalContent from '@/utils/saveLocalContent';
import DataLoading from '@/components/Common/DataLoading';
import ConfirmModal from '@/components/Common/ConfirmModal';
import { MODAL_MESSAGES } from '@/components/Common/ConfirmationModalMessage';
import { useRouter } from 'next/navigation';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import { useTravelStore } from '@/store/scheduleStore';

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const permissions = [
  { value: 'ALL', label: '모두 허용', description: '편집 및 채팅을 허용' },
  { value: 'EDIT', label: '편집 허용', description: '편집 허용, 채팅 불가' },
  { value: 'CHAT', label: '채팅 허용', description: '편집 불가, 채팅 허용' },
  { value: 'READ', label: '읽기 허용', description: '편집 및 채팅 불가' },
  { value: 'QUIT', label: '내보내기', description: '' },
  { value: 'LEAVE', label: '일정나가기', description: '' },
];

// 참석자 메뉴가 화면 아래로 넘치고(모달 바깥 여백 16px 포함) 위쪽이 더 넓으면 버튼 위로 펼친다.
// 스크롤해서 보여 주면 버튼이 움직여, 같은 자리를 다시 누를 때 '내보내기'가 눌릴 수 있다
const openUpIfNoRoom = (menu: HTMLUListElement | null) => {
  if (!menu) return;
  const { top, bottom } = menu.getBoundingClientRect();
  if (bottom > window.innerHeight - 16 && top > window.innerHeight / 2) {
    menu.style.top = 'auto';
    menu.style.bottom = '100%';
  }
};

const InviteModal = ({ isOpen, onClose }: InviteModalProps) => {
  const router = useRouter();
  // useParams의 반환 타입을 업데이트
  const params = useParams();
  const scheduleId = params?.scheduleId as string;
  const [email, setEmail] = useState<string>('');
  const { getDecryptedCookie } = saveLocalContent();
  const [selectedPermission, setSelectedPermission] = useState<string>('EDIT');
  const [isMainDropdownOpen, setIsMainDropdownOpen] = useState<boolean>(false);
  const [dropdownStates, setDropdownStates] = useState<{
    [key: string]: boolean;
  }>({});
  const [allUsers, setAllUsers] = useState<Attendee[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  // 확인 창에서 물어보는 중인 동작 (내보내기·일정나가기는 되돌릴 수 없다)
  const [confirming, setConfirming] = useState<{
    message: typeof MODAL_MESSAGES.confirmRemoveAttendee;
    onConfirm: () => void;
  } | null>(null);

  // Snackbar 상태
  const [alertOpen, setAlertOpen] = useState<boolean>(false);
  const [alertMessage, setAlertMessage] = useState<string>('');
  const [alertSeverity, setAlertSeverity] = useState<
    'success' | 'error' | 'warning' | 'info'
  >('info');

  const loggedInNickname = getDecryptedCookie('nickname');
  const attendeesUpdatedAt = useTravelStore(
    (state) => state.attendeesUpdatedAt
  );

  const loggedInIsAuthor = useMemo(() => {
    const author = allUsers.find((user) => user.role === 'AUTHOR');
    return author && author.nickname === loggedInNickname;
  }, [allUsers, loggedInNickname]);

  // loggedInNickname과 동일한 사용자를 최상단�� 노출
  const sortedUsers = useMemo(() => {
    return [...allUsers].sort((a, b) => {
      if (a.nickname === loggedInNickname && b.nickname !== loggedInNickname)
        return -1;
      if (b.nickname === loggedInNickname && a.nickname !== loggedInNickname)
        return 1;
      return 0;
    });
  }, [allUsers, loggedInNickname]);

  useEffect(() => {
    const loadAttendees = async () => {
      if (isOpen) {
        try {
          const response = await fetchScheduleAttendees(Number(scheduleId));
          if (response.success) {
            setAllUsers(response.data || []);
          } else {
            console.error('참석자 조회 실패:', response.message);
          }
        } catch (err) {
          console.error('참석자 조회 중 오류 발생:', err);
        } finally {
          setIsLoading(false);
        }
      }
    };

    loadAttendees();
    // 열려 있는 동안 참석자 변경 이벤트가 오면 목록을 다시 불러온다
  }, [isOpen, scheduleId, attendeesUpdatedAt]);

  // 참석자 목록 다시 불러오기 (다른 사용자가 나간 경우 등 서버 상태와 맞춘다)
  const reloadAttendees = async () => {
    try {
      const response = await fetchScheduleAttendees(Number(scheduleId));
      if (response.success) {
        setAllUsers(response.data || []);
      } else {
        console.error('참석자 정보 업데이트 실패:', response.message);
      }
    } catch (error) {
      console.error('참석자 정보 갱신 중 오류 발생:', error);
    }
  };

  const toggleDropdown = (userEmail: string) => {
    setIsMainDropdownOpen(false);
    setDropdownStates((prev) => ({
      [userEmail]: !prev[userEmail],
    }));
  };

  const toggleMainDropdown = () => {
    setDropdownStates({});
    setIsMainDropdownOpen((prev) => !prev);
  };

  const handleShareClick = async () => {
    try {
      const response = await shareSchedule(
        Number(scheduleId),
        email,
        selectedPermission as 'ALL' | 'EDIT' | 'CHAT' | 'READ'
      );

      if (response.success) {
        setAlertMessage('공유가 완료되었습니다.');
        setAlertSeverity('success');
        setAlertOpen(true);
        await reloadAttendees();
        setEmail('');
        setSelectedPermission('EDIT');
      } else {
        setAlertMessage(response.message || '공유에 실패했습니다.');
        setAlertSeverity('error');
        setAlertOpen(true);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '공유에 실패했습니다.';
      setAlertMessage(message);
      setAlertSeverity('error');
      setAlertOpen(true);
    }
  };

  const handlePermissionChange = async (
    { attendeeId, nickname, permission }: Attendee,
    newPermission: string
  ) => {
    // 이미 가진 권한이면 메뉴만 닫는다 (참석자 메뉴에는 자기 권한이 표시용으로 들어 있다)
    if (newPermission === permission) {
      setDropdownStates({});
      return;
    }
    if (newPermission === 'QUIT') {
      setDropdownStates({});
      setConfirming({
        message: {
          ...MODAL_MESSAGES.confirmRemoveAttendee,
          description: `${nickname}님을 ${MODAL_MESSAGES.confirmRemoveAttendee.description}`,
        },
        onConfirm: () => handleQuitSchedule(attendeeId),
      });
      return;
    }
    if (newPermission === 'LEAVE') {
      setDropdownStates({});
      setConfirming({
        message: MODAL_MESSAGES.confirmLeaveSchedule,
        onConfirm: handleLeaveSchedule,
      });
      return;
    }
    try {
      const response = await updatePermission(
        Number(scheduleId),
        attendeeId,
        newPermission as 'ALL' | 'EDIT' | 'CHAT' | 'READ'
      );
      if (response.success) {
        setAllUsers((prevUsers) =>
          prevUsers.map((user) =>
            user.attendeeId === attendeeId
              ? {
                  ...user,
                  permission: newPermission as 'ALL' | 'EDIT' | 'CHAT' | 'READ',
                }
              : user
          )
        );
        setDropdownStates({});
      } else {
        setAlertMessage(response.message || '권한 변경에 실패했습니다.');
        setAlertSeverity('error');
        setAlertOpen(true);
        setDropdownStates({});
        await reloadAttendees();
      }
    } catch (error) {
      // 이미 나간 사용자 등: 서버 메시지를 보여주고 목록을 최신 상태로 맞춘다
      setAlertMessage(
        error instanceof Error ? error.message : '권한 변경에 실패했습니다.'
      );
      setAlertSeverity('error');
      setAlertOpen(true);
      setDropdownStates({});
      await reloadAttendees();
    }
  };

  // 일정 내보내기
  const handleQuitSchedule = async (attendeeId: number) => {
    try {
      const response = await quitSchedule(Number(scheduleId), attendeeId);
      if (response.success) {
        setAlertMessage('일정에서 내보내졌습니다.');
        setAlertSeverity('success');
        setAlertOpen(true);
        setAllUsers((prevUsers) =>
          prevUsers.filter((user) => user.attendeeId !== attendeeId)
        );
      } else {
        setAlertMessage(response.message || '내보내기에 실패했습니다.');
        setAlertSeverity('error');
        setAlertOpen(true);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '내보내기에 실패했습니다.';
      setAlertMessage(message);
      setAlertSeverity('error');
      setAlertOpen(true);
    }
  };

  // 일정 나가기
  const handleLeaveSchedule = async () => {
    try {
      const response = await leaveSchedule(Number(scheduleId));
      if (response.success) {
        setAlertMessage('일정에서 나갔습니다.');
        setAlertSeverity('success');
        setAlertOpen(true);
        setAllUsers((prevUsers) =>
          prevUsers.filter((user) => user.role === 'AUTHOR')
        );
        onClose();
        router.push('/Schedule');
      } else {
        setAlertMessage('일정 나가기 실패');
        setAlertSeverity('error');
        setAlertOpen(true);
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '일정 나가기에 실패했습니다.';
      setAlertMessage(message);
      setAlertSeverity('error');
      setAlertOpen(true);
    }
  };

  const handleAlertClose = (
    event?: React.SyntheticEvent | Event,
    reason?: string
  ) => {
    if (reason === 'clickaway') return;
    setAlertOpen(false);
  };

  if (!isOpen) return null;

  return (
    <ModalOverlay>
      <ModalContainer>
        <Header>
          <Image src={triptuneIcon} alt='파비콘' width={24} height={24} />
          <ModalTitle>공유하기</ModalTitle>
          <CloseButton onClick={onClose}>✕</CloseButton>
        </Header>
        <Divider />
        {loggedInIsAuthor && (
          <ShareSection>
            <EmailInputContainer>
              <EmailInput
                type='email'
                placeholder='공유할 이메일 입력'
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <DropdownWrapper>
                <DropdownButton onClick={toggleMainDropdown}>
                  {
                    permissions.find((p) => p.value === selectedPermission)
                      ?.label
                  }
                  <DropdownIcon>▼</DropdownIcon>
                </DropdownButton>
                {isMainDropdownOpen && (
                  <DropdownMenu>
                    {permissions.slice(0, 4).map((permission) => (
                      <DropdownItem
                        key={permission.value}
                        isSelected={selectedPermission === permission.value}
                        onClick={() => {
                          setSelectedPermission(permission.value);
                          setIsMainDropdownOpen(false);
                        }}
                      >
                        <>{permission.label}</>
                        <DropdownDescription>
                          {permission.description}
                        </DropdownDescription>
                      </DropdownItem>
                    ))}
                  </DropdownMenu>
                )}
              </DropdownWrapper>
            </EmailInputContainer>
            <ShareButton onClick={handleShareClick}>공유</ShareButton>
          </ShareSection>
        )}
        <UserListHeader>
          <UserListTitle>공유중인 사용자</UserListTitle>
          <NoticeText>※ 사용자는 최대 5명까지 공유 가능합니다.</NoticeText>
        </UserListHeader>
        <Divider />
        {isLoading ? (
          <DataLoading />
        ) : (
          <UserList>
            {sortedUsers.map((user) => (
              <UserListItem key={user.email}>
                <UserDetails>
                  <ProfileImageWrapper>
                    <Image
                      src={user.profileUrl}
                      alt={`${user.nickname}님의 프로필`}
                      width={38}
                      height={38}
                    />
                  </ProfileImageWrapper>
                  <UserInfoContainer>
                    <UserName>
                      {user.nickname}
                      {user.nickname === loggedInNickname ? ' (나)' : ''}
                    </UserName>
                    <UserEmail>{user.email}</UserEmail>
                  </UserInfoContainer>
                </UserDetails>
                {user.role === 'AUTHOR' ? (
                  <AuthorLabel>작성자</AuthorLabel>
                ) : loggedInIsAuthor || loggedInNickname === user.nickname ? (
                  <DropdownWrapper>
                    <DropdownButton onClick={() => toggleDropdown(user.email)}>
                      {
                        permissions.find((p) => p.value === user.permission)
                          ?.label
                      }
                      <DropdownIcon>▼</DropdownIcon>
                    </DropdownButton>
                    {dropdownStates[user.email] && (
                      <DropdownMenu ref={openUpIfNoRoom}>
                        {loggedInIsAuthor ? (
                          <>
                            {permissions.slice(0, 4).map((permission) => (
                              <DropdownItem
                                key={permission.value}
                                isSelected={
                                  user.permission === permission.value
                                }
                                onClick={() =>
                                  handlePermissionChange(user, permission.value)
                                }
                              >
                                <strong>{permission.label}</strong>
                                <DropdownDescription>
                                  {permission.description}
                                </DropdownDescription>
                              </DropdownItem>
                            ))}
                            <hr />
                            {permissions.slice(4, 5).map((permission) => (
                              <DropdownItem
                                key={permission.value}
                                onClick={() =>
                                  handlePermissionChange(user, permission.value)
                                }
                              >
                                <strong>{permission.label}</strong>
                                <DropdownDescription>
                                  {permission.description}
                                </DropdownDescription>
                              </DropdownItem>
                            ))}
                          </>
                        ) : (
                          <>
                            <DropdownItem
                              key={user.permission}
                              isSelected={true}
                              onClick={() =>
                                handlePermissionChange(user, user.permission)
                              }
                            >
                              <strong>
                                {
                                  permissions.find(
                                    (p) => p.value === user.permission
                                  )?.label
                                }
                              </strong>
                              <DropdownDescription>
                                {
                                  permissions.find(
                                    (p) => p.value === user.permission
                                  )?.description
                                }
                              </DropdownDescription>
                            </DropdownItem>
                            <hr />
                            <DropdownItem
                              key='LEAVE'
                              onClick={() =>
                                handlePermissionChange(user, 'LEAVE')
                              }
                            >
                              <strong>
                                {
                                  permissions.find((p) => p.value === 'LEAVE')
                                    ?.label
                                }
                              </strong>
                              <DropdownDescription>
                                {
                                  permissions.find((p) => p.value === 'LEAVE')
                                    ?.description
                                }
                              </DropdownDescription>
                            </DropdownItem>
                          </>
                        )}
                      </DropdownMenu>
                    )}
                  </DropdownWrapper>
                ) : (
                  <span>
                    {
                      permissions.find((p) => p.value === user.permission)
                        ?.label
                    }
                  </span>
                )}
              </UserListItem>
            ))}
          </UserList>
        )}
      </ModalContainer>
      {confirming && (
        <ConfirmModal
          isOpen
          message={confirming.message}
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            setConfirming(null);
            confirming.onConfirm();
          }}
        />
      )}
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
    </ModalOverlay>
  );
};

export default InviteModal;

// Styled-components
const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  //top: 0;
  //left: 0;
  width: 100%;
  height: 100%;
  background-color: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 16px;
  overflow-y: auto;
  z-index: 1000;
`;

// 좁은 화면에서는 양옆 16px 여백을 남기고 줄어든다.
// 위로 올리는 여백(200px)은 화면 높이 900px 이상에서만 다 쓰고, 낮은 화면에서는 줄여 머리가 잘리지 않게 한다
const ModalContainer = styled.div`
  margin-bottom: clamp(0px, 100vh - 700px, 200px);
  background: #fff;
  width: min(591px, 100%);
  border-radius: 30px 0;
  box-shadow: 0 8px 24px 0 rgba(0, 0, 0, 0.3);
  padding: 20px;

  /* 휴대폰과 낮은 창에서는 화면 가운데. 아이폰 사파리의 100vh는 주소창까지 포함한 높이라
     위 여백이 남는 공간을 다 차지해 모달이 맨 위에 붙는다.
     auto 여백은 모달이 화면보다 길 때 0이 되어, 닫기 버튼이 화면 위로 잘리지 않는다 */
  @media (max-width: 767px), (max-height: 700px) {
    margin: auto 0;
  }

  /* 가로로 눕힌 휴대폰처럼 모달(약 510px)보다 낮은 화면: 위아래가 잘리지 않게 화면 안에서 스크롤 */
  @media (max-height: 560px) {
    max-height: 100%;
    overflow-y: auto;
  }
`;

const Header = styled.div`
  display: flex;
  align-items: center;
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  cursor: pointer;
  color: #888;
  font-size: 20px;
  margin-left: auto;
`;

const EmailInputContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border-radius: 10px;
  border: 1px solid #d9d9d9;
  background: #fff;
  height: 47px;
  flex: 1;
  min-width: 0;
  margin-top: 21px;

  @media (max-width: 599px) {
    flex-basis: 100%;
  }
`;

const EmailInput = styled.input`
  flex: 1;
  min-width: 0;
  padding: 10px;
  border: none;
  outline: none;
  color: #555;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
  line-height: 150%; /* 18px */
  background: transparent;

  &::placeholder {
    color: #999;
  }
`;

const DropdownWrapper = styled.div`
  position: relative;
  width: 96px;
  flex-shrink: 0;
`;

const DropdownButton = styled.button`
  padding: 0 10px;
  text-align: left;
  cursor: pointer;
  width: 96px;
  height: 31px;
  flex-shrink: 0;
  border-radius: 7px;
  background: #edf9f7;
  border: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
`;

const DropdownIcon = styled.span`
  font-size: 12px;
  color: #888;
`;

const DropdownMenu = styled.ul`
  position: absolute;
  top: 100%;
  left: 0;
  background: #fff;
  list-style: none;
  padding: 5px 0;
  z-index: 10;
  width: 138px;
  flex-shrink: 0;
  border-radius: 10px;
  border: 1px solid #e8e8e8;
  box-shadow: 0 4px 4px 0 rgba(0, 0, 0, 0.25);

  /* 버튼이 화면 오른쪽 끝에 붙는 모바일에서는 메뉴를 왼쪽으로 펼친다 */
  @media (max-width: 599px) {
    left: auto;
    right: 0;
  }
`;

const DropdownItem = styled.li<{ isSelected?: boolean }>`
  width: 120px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 5px;
  /* 두 줄(약 36px)이 높이 44px 안에 들어가도록 위아래 여백 대신 가운데 정렬 */
  padding: 0 15px;
  cursor: pointer;
  font-size: 14px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  white-space: nowrap;
  margin-left: 9px;
  background-color: ${(props) =>
    props.isSelected ? '#EDF9F7' : 'transparent'};

  &:hover {
    background-color: #f5f5f5;
  }
`;

const DropdownLabel = styled.p``;

const DropdownDescription = styled.p`
  color: #666;
  margin: 2px 0 0 0;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 9px;
  font-style: normal;
  font-weight: 400;
  line-height: 150%; /* 13.5px */
`;

const ShareButton = styled.button`
  background-color: #76adac;
  color: #fff;
  border: none;
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  width: 67px;
  height: 47px;
  padding: 6px 12px;
  justify-content: center;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
  text-align: center;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: 145%; /* 20.3px */
  margin-top: 21px;

  /* 모바일: 이메일 입력줄 아래 한 줄 전체 */
  @media (max-width: 599px) {
    width: 100%;
    height: 44px;
    margin-top: 0;
  }
`;

const UserListHeader = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  column-gap: 8px;
`;

const UserListTitle = styled.h3`
  margin: 0;
  color: #000;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: 145%; /* 20.3px */
`;

const NoticeText = styled.p`
  color: #f86c6c;
  text-align: center;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 11px;
  font-style: normal;
  font-weight: 400;
  line-height: 150%; /* 16.5px */
`;

const Divider = styled.hr`
  border: none;
  border-top: 1px solid #ddd;
  margin: 10px 0;
`;

const UserList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

const UserListItem = styled.li`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 10px 0;
  border-bottom: 1px solid #f0f0f0;
`;

const UserDetails = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
`;

const ProfileImageWrapper = styled.div`
  width: 38px;
  height: 38px;
  flex-shrink: 0;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const UserEmail = styled.span`
  color: #848282;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 12px;
  font-style: normal;
  font-weight: 400;
  line-height: 150%; /* 18px */
  overflow-wrap: anywhere; /* 긴 이메일은 줄바꿈 */
`;

const UserInfoContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const UserName = styled.span`
  color: #000;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 14px;
  font-style: normal;
  font-weight: 400;
  line-height: 145%; /* 20.3px */
`;

const AuthorLabel = styled.span`
  display: flex;
  height: 34px;
  flex-direction: column;
  justify-content: center;
  flex-shrink: 0;
  color: #000;
  text-align: center;
  font-style: normal;
  width: 100px;
  background: #f3f8f8;
  font-family:
    NOto Sans KR,
    sans-serif;
  font-size: 12px;
  font-weight: 400;
  line-height: 150%; /* 18px */
`;

const ModalTitle = styled.h1`
  color: #000;
  font-family: 'Noto Sans KR', sans-serif;
  font-size: 20px;
  font-weight: 400;
  font-style: normal;
  line-height: 130%; /* 26px */
  width: 74px;
  height: 26px;
  margin-left: 5px;
`;

const ShareSection = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 20px;

  @media (max-width: 599px) {
    flex-wrap: wrap;
  }
`;
