import React, { useEffect, useRef, useState } from 'react';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import { useInView } from 'react-intersection-observer';
import { useTravelStore } from '@/store/scheduleStore';
import { useParams } from 'next/navigation';
import { Route } from '@/types/scheduleType';
import styles from '@/styles/Schedule.module.css';
import Image from 'next/image';
import locationIcon from '../../../../public/assets/images/일정 만들기/일정 저장 및 수정/mapIcon.png';
import travelRootEmptyIcon from '../../../../public/assets/images/일정 만들기/일정 저장 및 수정/travelRootEmptyIcon.png';
import trashIconGray from '../../../../public/assets/images/일정 만들기/일정 저장 및 수정/trashIconGray.png';
import trashIconRed from '../../../../public/assets/images/일정 만들기/일정 저장 및 수정/trashIconRed.png';
import routeVector from '../../../../public/assets/images/일정 만들기/일정 저장 및 수정/routeVector.png';

// 여행 루트 API 한 페이지 크기
const ROUTE_PAGE_SIZE = 5;

// 목록 드롭 영역: 목록 안에 놓는 순간 바뀐 순서를 서버에 저장
// (항목 위에 놓아도 항목에는 drop이 없어 여기로 전달된다)
// 렌더마다 다시 만들어지면 목록 스크롤이 초기화되므로 컴포넌트 밖에 둔다
const RouteListDrop = ({
  onDrop,
  children,
}: {
  onDrop: (route: Route) => void;
  children: React.ReactNode;
}) => {
  const listRef = useRef<HTMLUListElement>(null);
  const [, drop] = useDrop({
    accept: 'PLACE',
    drop: (item: { place: Route }) => onDrop(item.place),
  });
  drop(listRef);

  return (
    <ul
      ref={listRef}
      className={styles.routeListContainer}
      style={{ flex: 1, minHeight: 0, maxHeight: 'none' }}
    >
      {children}
    </ul>
  );
};

// 개별 장소 항목
// 부모 안에 정의하면 순서를 바꿀 때마다 새 컴포넌트로 다시 마운트되므로 밖에 둔다
const PlaceItem = ({
  place,
  index,
  isLast,
  scheduleId,
}: {
  place: Route;
  index: number;
  isLast: boolean;
  scheduleId: number;
}) => {
  const { onMovePlace, startDrag, endDrag } = useTravelStore();
  const ref = useRef<HTMLLIElement>(null);
  const address = `${place.address} ${place.detailAddress ?? ''}`;

  // 드래그를 설정
  const [{ isDragging }, drag] = useDrag({
    type: 'PLACE',
    item: () => {
      startDrag();
      return { place };
    },
    end: (_item, monitor) => {
      endDrag(scheduleId, monitor.didDrop());
    },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  });

  // 드롭을 설정
  const [, drop] = useDrop({
    accept: 'PLACE',
    hover(item: { place: Route }) {
      if (!ref.current) return;
      // 드래그 중에도 내 추가·삭제가 반영되면 목록이 바뀌므로, 끌고 있는 카드의 위치는 매번 찾는다
      const dragIndex = useTravelStore
        .getState()
        .travelRoute.findIndex(({ routeId }) => routeId === item.place.routeId);
      const hoverIndex = index;

      if (dragIndex !== hoverIndex && dragIndex !== -1) {
        onMovePlace(dragIndex, hoverIndex);
      }
    },
  });

  // 드래그와 드롭을 참조에 연결
  drag(drop(ref));

  return (
    <li
      ref={ref}
      className={styles.placeItem}
      style={{ opacity: isDragging ? 0.5 : 1 }}
    >
      <div className={styles.placeIndexContainer}>
        <div className={styles.indexCircle}>{index + 1}</div>
      </div>
      {!isLast && (
        <Image
          className={styles.routeVector}
          src={routeVector}
          alt={'routeVector'}
          width={0}
          height={66}
        />
      )}
      <div
        className={styles.placeThumbnail}
        style={{ width: '60px', height: '60px', minWidth: '60px' }}
      >
        {place.thumbnailUrl ? (
          <Image
            src={place.thumbnailUrl}
            alt={place.placeName}
            width={60}
            height={60}
            className={styles.thumbnailImage}
            priority
          />
        ) : (
          <div
            className={styles.noImage}
            style={{ width: '60px', height: '60px', fontSize: '8px' }}
          >
            이미지 없음
          </div>
        )}
      </div>
      <div className={styles.placeInfo}>
        <div className={styles.placeName} title={place.placeName}>
          {place.placeName}
        </div>
        <p className={styles.placeDetailAddress} title={address}>
          <Image src={locationIcon} alt='장소' width={8} height={12} />
          <span>&nbsp;{address}</span>
        </p>
      </div>
    </li>
  );
};

// 삭제 드롭존
const DeleteDropZone = ({ onDrop }: { onDrop: (route: Route) => void }) => {
  const dropRef = useRef<HTMLDivElement>(null);
  const [{ isOver }, drop] = useDrop({
    accept: 'PLACE',
    drop: (item: { place: Route }) => onDrop(item.place),
    collect: (monitor) => ({
      isOver: monitor.isOver(),
    }),
  });
  drop(dropRef);

  return (
    <div
      className={`${styles.deleteZone} ${isOver ? styles.trashRed : ''}`}
      ref={dropRef}
    >
      <div className={styles.deleteZoneContent}>
        <Image
          src={isOver ? trashIconRed : trashIconGray}
          alt='trash'
          width={13}
          height={17}
        />
        삭제
      </div>
    </div>
  );
};

const ScheduleRoute = () => {
  // URL 파라미터에서 scheduleId 가져오기
  // useParams의 반환 타입을 업데이트
  const params = useParams();
  const scheduleId = params?.scheduleId as string;

  // Zustand store에서 액션 및 상태 가져오기
  const { travelRoute, deleteRoute, saveRouteOrder, loadRoutes, endDrag } =
    useTravelStore();

  // 무한 스크롤: 순서 변경 시 전체 순서(orderedRouteIds)를 보내야 하므로 데이터는 모두 받아 두고,
  // 화면에는 API 페이지 크기(5개)씩 늘려가며 보여준다
  const { ref, inView } = useInView();
  const [visibleCount, setVisibleCount] = useState(ROUTE_PAGE_SIZE);

  // 여행 루트 탭 클릭 시 조회
  useEffect(() => {
    if (scheduleId) loadRoutes(Number(scheduleId));
  }, [scheduleId, loadRoutes]);

  // 드래그 중에 목록이 사라지면(마지막 카드 삭제, 로그인 만료 등) 드래그의 end가 불리지 않으므로 여기서 끝낸다
  const isEmpty = travelRoute.length === 0;
  useEffect(
    () => () => {
      endDrag(Number(scheduleId), false);
    },
    [scheduleId, isEmpty, endDrag]
  );

  // 목록 바닥(inView)에 닿으면 다음 5개를 보여준다
  // visibleCount를 deps에 넣어, 늘린 뒤에도 바닥이 보이면 계속 이어서 늘린다
  useEffect(() => {
    if (inView && visibleCount < travelRoute.length) {
      setVisibleCount((count) => count + ROUTE_PAGE_SIZE);
    }
  }, [inView, visibleCount, travelRoute.length]);

  // 여행 경로가 없는 경우 안내 메시지 표시
  if (isEmpty) {
    return (
      <div className={styles.noResults}>
        <Image
          src={travelRootEmptyIcon}
          alt={'no-schedule-root'}
          width={293}
          height={158}
        />
        <div className={styles.noText}>여행 루트가 비어 있습니다.</div>
        <br />
        <p>여행지 검색을 통해 여행 루트에 장소를 추가해주세요.</p>
      </div>
    );
  }

  // 여행 경로와 삭제 드롭존 렌더링
  return (
    <DndProvider backend={HTML5Backend}>
      {/* 좌측 패널(=지도/대화창과 같은 825px) 안에서 입력·탭 아래 남는 공간을 모두 채움
          → 목록은 가운데에서 스크롤, 삭제 버튼은 패널 하단(지도·대화창과 같은 선)에 고정 */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          paddingBottom: '42px', // Figma: 삭제 버튼이 패널 하단에서 42px 위에 위치
        }}
      >
        <RouteListDrop onDrop={() => saveRouteOrder(Number(scheduleId))}>
          {travelRoute.slice(0, visibleCount).map((place, index) => (
            <PlaceItem
              key={place.routeId}
              place={place}
              index={index}
              isLast={index === travelRoute.length - 1}
              scheduleId={Number(scheduleId)}
            />
          ))}
          <li ref={ref} style={{ height: '1px', listStyle: 'none' }} />
        </RouteListDrop>
        {/* 같은 장소가 두 번 있을 수 있으므로 끌어온 루트 하나만 지운다 */}
        <DeleteDropZone
          onDrop={(route) => deleteRoute(Number(scheduleId), route.routeId)}
        />
      </div>
    </DndProvider>
  );
};

export default ScheduleRoute;
