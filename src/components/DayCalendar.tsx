import React, { useState, useMemo } from 'react';
import { Order, Settings } from '../types';
import { 
  ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, Sparkles, 
  Plus, User, CheckCircle2, CalendarDays, CalendarRange, Eye, 
  AlertCircle, ChevronDown, Check, Phone, DollarSign
} from 'lucide-react';
import { cn } from '../lib/utils';

export type CalendarViewMode = 'month' | 'week' | 'day';

interface DayCalendarProps {
  orders: Order[];
  settings: Settings;
  onSelectOrder?: (order: Order) => void;
  onNewAppointment?: (date: string, time: string) => void;
  initialViewMode?: CalendarViewMode;
}

export default function DayCalendar({
  orders,
  settings,
  onSelectOrder,
  onNewAppointment,
  initialViewMode = 'day'
}: DayCalendarProps) {
  const [viewMode, setViewMode] = useState<CalendarViewMode>(initialViewMode);
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return new Date().toISOString().split('T')[0];
  });

  const isEn = settings.language === 'en';
  const isEs = settings.language === 'es';
  const lang = isEn ? 'en' : isEs ? 'es' : 'pt';
  const currencySymbol = settings.currency === 'USD' ? '$' : 'R$';

  // Helper to parse time string (e.g. "09:30" or "09:30 AM") to minutes from midnight
  const timeToMinutes = (timeStr: string) => {
    if (!timeStr) return 0;
    const clean = timeStr.trim();
    const isPM = clean.toUpperCase().includes('PM');
    const isAM = clean.toUpperCase().includes('AM');
    const parts = clean.replace(/[^\d:]/g, '').split(':');
    let hours = parseInt(parts[0], 10) || 0;
    const minutes = parseInt(parts[1], 10) || 0;
    if (isPM && hours < 12) hours += 12;
    if (isAM && hours === 12) hours = 0;
    return hours * 60 + minutes;
  };

  // Helper to format time slot
  const formatTimeSlot = (slot: string) => {
    if (!slot) return '';
    const [h, m] = slot.split(':').map(Number);
    if (isEn) {
      const period = h >= 12 ? 'PM' : 'AM';
      const displayH = h % 12 === 0 ? 12 : h % 12;
      return `${String(displayH).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
    }
    return slot;
  };

  // Navigation handlers based on current view mode
  const handlePrev = () => {
    const current = new Date(selectedDate + 'T12:00:00');
    if (viewMode === 'day') {
      current.setDate(current.getDate() - 1);
    } else if (viewMode === 'week') {
      current.setDate(current.getDate() - 7);
    } else if (viewMode === 'month') {
      current.setMonth(current.getMonth() - 1);
    }
    setSelectedDate(current.toISOString().split('T')[0]);
  };

  const handleNext = () => {
    const current = new Date(selectedDate + 'T12:00:00');
    if (viewMode === 'day') {
      current.setDate(current.getDate() + 1);
    } else if (viewMode === 'week') {
      current.setDate(current.getDate() + 7);
    } else if (viewMode === 'month') {
      current.setMonth(current.getMonth() + 1);
    }
    setSelectedDate(current.toISOString().split('T')[0]);
  };

  const handleToday = () => {
    setSelectedDate(new Date().toISOString().split('T')[0]);
  };

  // Check if a given date string is holiday/closed
  const isHolidayForDate = (dateStr: string) => {
    if (!settings.holidays) return false;
    return settings.holidays.some(h => {
      if (typeof h === 'string') return h === dateStr;
      return h.date === dateStr;
    });
  };

  // Check working hours for a given date
  const getWorkingHoursForDate = (dateStr: string) => {
    const d = new Date(dateStr + 'T12:00:00');
    const dayOfWeek = d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
    const hours = settings.hairWorkingHours?.[dayOfWeek as keyof typeof settings.hairWorkingHours] 
      || settings.workingHours?.[dayOfWeek as keyof typeof settings.workingHours];
    return hours || { isOpen: true, start: '08:00', end: '19:00' };
  };

  // Calculate week range (Sunday to Saturday) around selectedDate
  const currentWeekDays = useMemo(() => {
    const current = new Date(selectedDate + 'T12:00:00');
    const dayOfWeek = current.getDay(); // 0 = Sun, 1 = Mon, ...
    const sunday = new Date(current);
    sunday.setDate(current.getDate() - dayOfWeek);

    const days: { dateStr: string; dateObj: Date; isSelected: boolean; isToday: boolean }[] = [];
    const todayStr = new Date().toISOString().split('T')[0];

    for (let i = 0; i < 7; i++) {
      const d = new Date(sunday);
      d.setDate(sunday.getDate() + i);
      const str = d.toISOString().split('T')[0];
      days.push({
        dateStr: str,
        dateObj: d,
        isSelected: str === selectedDate,
        isToday: str === todayStr
      });
    }
    return days;
  }, [selectedDate]);

  // Calculate month days grid for Month view
  const monthGridDays = useMemo(() => {
    const current = new Date(selectedDate + 'T12:00:00');
    const year = current.getFullYear();
    const month = current.getMonth();

    const firstDayOfMonth = new Date(year, month, 1);
    const lastDayOfMonth = new Date(year, month + 1, 0);

    const startDayOfWeek = firstDayOfMonth.getDay(); // 0 = Sun
    const totalDaysInMonth = lastDayOfMonth.getDate();

    const todayStr = new Date().toISOString().split('T')[0];
    const grid: {
      dateStr: string;
      dayNum: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      isSelected: boolean;
      isHoliday: boolean;
      orders: Order[];
    }[] = [];

    // Previous month filler days
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dayNum = prevMonthLastDay - i;
      const d = new Date(year, month - 1, dayNum, 12);
      const str = d.toISOString().split('T')[0];
      grid.push({
        dateStr: str,
        dayNum,
        isCurrentMonth: false,
        isToday: str === todayStr,
        isSelected: str === selectedDate,
        isHoliday: isHolidayForDate(str),
        orders: orders.filter(o => o.status !== 'cancelled' && (o.appointmentDate === str || o.pickupDate === str))
      });
    }

    // Current month days
    for (let day = 1; day <= totalDaysInMonth; day++) {
      const d = new Date(year, month, day, 12);
      const str = d.toISOString().split('T')[0];
      grid.push({
        dateStr: str,
        dayNum: day,
        isCurrentMonth: true,
        isToday: str === todayStr,
        isSelected: str === selectedDate,
        isHoliday: isHolidayForDate(str),
        orders: orders.filter(o => o.status !== 'cancelled' && (o.appointmentDate === str || o.pickupDate === str))
      });
    }

    // Next month filler days to complete grid (multiples of 7, up to 35 or 42)
    const remaining = (7 - (grid.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i, 12);
      const str = d.toISOString().split('T')[0];
      grid.push({
        dateStr: str,
        dayNum: i,
        isCurrentMonth: false,
        isToday: str === todayStr,
        isSelected: str === selectedDate,
        isHoliday: isHolidayForDate(str),
        orders: orders.filter(o => o.status !== 'cancelled' && (o.appointmentDate === str || o.pickupDate === str))
      });
    }

    return grid;
  }, [selectedDate, orders, settings.holidays]);

  // Format header title based on viewMode
  const getHeaderTitle = () => {
    try {
      const d = new Date(selectedDate + 'T12:00:00');
      const locale = isEn ? 'en-US' : isEs ? 'es-ES' : 'pt-BR';

      if (viewMode === 'month') {
        const monthName = d.toLocaleDateString(locale, { month: 'long' });
        const year = d.getFullYear();
        return `${monthName.charAt(0).toUpperCase() + monthName.slice(1)} ${year}`;
      }

      if (viewMode === 'week') {
        const start = currentWeekDays[0].dateObj;
        const end = currentWeekDays[6].dateObj;
        const startMonth = start.toLocaleDateString(locale, { month: 'short' });
        const endMonth = end.toLocaleDateString(locale, { month: 'short' });
        const startDay = start.getDate();
        const endDay = end.getDate();
        const year = end.getFullYear();

        return `${startMonth} ${startDay} – ${endMonth} ${endDay}, ${year}`;
      }

      // Day view
      const weekday = d.toLocaleDateString(locale, { weekday: 'long' });
      const month = d.toLocaleDateString(locale, { month: 'long' });
      const day = d.getDate();
      const year = d.getFullYear();

      return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)}, ${month.charAt(0).toUpperCase() + month.slice(1)} ${day}, ${year}`;
    } catch {
      return selectedDate;
    }
  };

  // Orders for the currently selected date
  const dayOrders = useMemo(() => {
    return orders.filter(o => {
      if (o.status === 'cancelled') return false;
      const orderDate = o.appointmentDate || o.pickupDate;
      return orderDate === selectedDate;
    });
  }, [orders, selectedDate]);

  // Hourly slots for Day and Week views
  const timeSlots = [
    '07:00', '07:30', '08:00', '08:30', '09:00', '09:30',
    '10:00', '10:30', '11:00', '11:30', '12:00', '12:30',
    '13:00', '13:30', '14:00', '14:30', '15:00', '15:30',
    '16:00', '16:30', '17:00', '17:30', '18:00', '18:30',
    '19:00', '19:30', '20:00'
  ];

  const weekDayNames = isEn 
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : isEs 
    ? ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
    : ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  // Month view statistics
  const monthStats = useMemo(() => {
    const current = new Date(selectedDate + 'T12:00:00');
    const year = current.getFullYear();
    const month = current.getMonth();

    const monthOrders = orders.filter(o => {
      if (o.status === 'cancelled') return false;
      const d = o.appointmentDate || o.pickupDate;
      if (!d) return false;
      const orderD = new Date(d + 'T12:00:00');
      return orderD.getFullYear() === year && orderD.getMonth() === month;
    });

    const totalRevenue = monthOrders.reduce((sum, o) => sum + (o.total || 0), 0);
    const completedCount = monthOrders.filter(o => o.status === 'completed').length;
    const pendingCount = monthOrders.filter(o => o.status === 'pending').length;

    return {
      total: monthOrders.length,
      revenue: totalRevenue,
      completed: completedCount,
      pending: pendingCount
    };
  }, [orders, selectedDate]);

  return (
    <div className="w-full bg-white/95 backdrop-blur-md rounded-3xl border border-stone-200 shadow-xl overflow-hidden mb-8 transition-all">
      {/* Top Header / View Switcher & Navigation */}
      <div className="p-4 sm:p-6 bg-gradient-to-r from-stone-50 via-white to-stone-50 border-b border-stone-200/80 space-y-4">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          
          {/* Left: View Mode Segmented Controls (MENSAL, SEMANAL, DO DIA) */}
          <div className="flex items-center gap-2">
            <div className="flex bg-stone-100 p-1 rounded-2xl border border-stone-200/80 shadow-inner">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={cn(
                  "px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 tracking-wide",
                  viewMode === 'month'
                    ? "bg-white text-stone-900 shadow-sm border border-stone-200/50 scale-[1.02]"
                    : "text-stone-500 hover:text-stone-900 hover:bg-white/50"
                )}
                style={viewMode === 'month' ? { color: settings.primaryColor } : {}}
              >
                <CalendarDays size={15} />
                <span>{isEn ? 'MONTH' : isEs ? 'MENSUAL' : 'MENSAL'}</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('week')}
                className={cn(
                  "px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 tracking-wide",
                  viewMode === 'week'
                    ? "bg-white text-stone-900 shadow-sm border border-stone-200/50 scale-[1.02]"
                    : "text-stone-500 hover:text-stone-900 hover:bg-white/50"
                )}
                style={viewMode === 'week' ? { color: settings.primaryColor } : {}}
              >
                <CalendarRange size={15} />
                <span>{isEn ? 'WEEK' : isEs ? 'SEMANAL' : 'SEMANAL'}</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode('day')}
                className={cn(
                  "px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 tracking-wide",
                  viewMode === 'day'
                    ? "bg-white text-stone-900 shadow-sm border border-stone-200/50 scale-[1.02]"
                    : "text-stone-500 hover:text-stone-900 hover:bg-white/50"
                )}
                style={viewMode === 'day' ? { color: settings.primaryColor } : {}}
              >
                <Clock size={15} />
                <span>{isEn ? 'DAY' : isEs ? 'DÍA' : 'DO DIA'}</span>
              </button>
            </div>
          </div>

          {/* Center/Right: Date Title & Fast Nav */}
          <div className="flex items-center gap-3 flex-wrap justify-between w-full lg:w-auto">
            <div className="text-left lg:text-right">
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-stone-400 block">
                {viewMode === 'month' 
                  ? (isEn ? 'MONTHLY VIEW' : 'VISÃO MENSAL') 
                  : viewMode === 'week' 
                  ? (isEn ? 'WEEKLY VIEW' : 'VISÃO SEMANAL') 
                  : (isEn ? 'DAILY VIEW' : 'VISÃO DO DIA')}
              </span>
              <h3 className="text-lg sm:text-xl font-serif font-bold text-stone-900">
                {getHeaderTitle()}
              </h3>
            </div>

            {/* Navigation Arrows + Today Button */}
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-stone-100 rounded-2xl p-1 border border-stone-200">
                <button
                  type="button"
                  onClick={handlePrev}
                  title={isEn ? 'Previous' : 'Anterior'}
                  className="p-2 hover:bg-white rounded-xl text-stone-700 transition-colors shadow-sm cursor-pointer"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  type="button"
                  onClick={handleToday}
                  className="px-3 py-1.5 text-xs font-bold text-stone-700 hover:bg-white rounded-xl transition-all uppercase tracking-wider cursor-pointer"
                >
                  {isEn ? 'TODAY' : isEs ? 'HOY' : 'HOJE'}
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  title={isEn ? 'Next' : 'Próximo'}
                  className="p-2 hover:bg-white rounded-xl text-stone-700 transition-colors shadow-sm cursor-pointer"
                >
                  <ChevronRight size={18} />
                </button>
              </div>

              {/* Native Date Picker Popover */}
              <div className="relative">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={e => e.target.value && setSelectedDate(e.target.value)}
                  className="w-10 h-10 opacity-0 absolute inset-0 cursor-pointer z-10"
                />
                <div className="w-10 h-10 rounded-2xl bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-700 hover:bg-white transition-colors cursor-pointer shadow-sm">
                  <CalendarIcon size={18} />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Month Metrics (Only visible in Month view) */}
        {viewMode === 'month' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-stone-200/60">
            <div className="p-2.5 rounded-xl bg-stone-100/70 border border-stone-200/50 flex flex-col">
              <span className="text-[10px] uppercase font-bold text-stone-400">{isEn ? 'Total Bookings' : 'Total Agendamentos'}</span>
              <span className="text-lg font-bold text-stone-800">{monthStats.total}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100 flex flex-col">
              <span className="text-[10px] uppercase font-bold text-emerald-600">{isEn ? 'Completed' : 'Finalizados'}</span>
              <span className="text-lg font-bold text-emerald-800">{monthStats.completed}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 border border-amber-100 flex flex-col">
              <span className="text-[10px] uppercase font-bold text-amber-600">{isEn ? 'Pending' : 'Pendentes'}</span>
              <span className="text-lg font-bold text-amber-800">{monthStats.pending}</span>
            </div>
            <div className="p-2.5 rounded-xl bg-stone-100/70 border border-stone-200/50 flex flex-col">
              <span className="text-[10px] uppercase font-bold text-stone-400">{isEn ? 'Projected Revenue' : 'Receita Prevista'}</span>
              <span className="text-lg font-bold text-stone-900 font-mono">
                {currencySymbol} {monthStats.revenue.toFixed(2)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================== */}
      {/* 1. MONTH VIEW (MENSAL)                                     */}
      {/* ========================================================== */}
      {viewMode === 'month' && (
        <div className="p-4 sm:p-6 space-y-4">
          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
            {weekDayNames.map((name, idx) => (
              <div 
                key={idx} 
                className="py-2 text-[11px] font-bold uppercase tracking-wider text-stone-500 bg-stone-50 rounded-xl"
              >
                {name}
              </div>
            ))}
          </div>

          {/* Month grid cells */}
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {monthGridDays.map((cell, idx) => {
              const hasOrders = cell.orders.length > 0;
              const pendingCount = cell.orders.filter(o => o.status === 'pending').length;
              const completedCount = cell.orders.filter(o => o.status === 'completed').length;

              return (
                <div
                  key={idx}
                  onClick={() => {
                    setSelectedDate(cell.dateStr);
                  }}
                  className={cn(
                    "min-h-[85px] sm:min-h-[110px] p-2 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between relative group",
                    cell.isSelected
                      ? "ring-2 ring-stone-900 border-stone-900 bg-stone-50/90 shadow-md scale-[1.01] z-10"
                      : cell.isToday
                      ? "border-amber-400 bg-amber-50/30 hover:border-stone-400"
                      : cell.isCurrentMonth
                      ? "bg-white border-stone-200/80 hover:border-stone-400 hover:bg-stone-50/50"
                      : "bg-stone-50/40 border-stone-100 opacity-40 hover:opacity-75"
                  )}
                >
                  {/* Top: Day Number + Badges */}
                  <div className="flex justify-between items-start">
                    <span className={cn(
                      "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-mono",
                      cell.isToday
                        ? "bg-stone-900 text-white shadow-sm"
                        : cell.isSelected
                        ? "bg-stone-200 text-stone-900 font-extrabold"
                        : "text-stone-700"
                    )}>
                      {cell.dayNum}
                    </span>

                    {cell.isHoliday && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 uppercase" title="Bloqueado / Feriado">
                        Off
                      </span>
                    )}
                  </div>

                  {/* Middle: Appointment chips / preview */}
                  <div className="space-y-1 my-1 overflow-hidden">
                    {cell.orders.slice(0, 2).map((order) => (
                      <div
                        key={order.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectOrder?.(order);
                        }}
                        className={cn(
                          "px-1.5 py-0.5 rounded-lg text-[10px] font-medium truncate flex items-center gap-1 transition-transform hover:scale-[1.02]",
                          order.status === 'completed'
                            ? "bg-emerald-100/80 text-emerald-900 border border-emerald-200/60"
                            : "bg-stone-100 text-stone-800 border border-stone-200/80"
                        )}
                        title={`${order.appointmentTime || ''} - ${order.customerName}`}
                      >
                        <span className="font-bold font-mono shrink-0">{order.appointmentTime?.split(' ')[0] || ''}</span>
                        <span className="truncate">{order.customerName}</span>
                      </div>
                    ))}

                    {cell.orders.length > 2 && (
                      <span className="text-[9px] font-bold text-stone-500 pl-1 block">
                        +{cell.orders.length - 2} {isEn ? 'more' : 'mais'}
                      </span>
                    )}
                  </div>

                  {/* Bottom: Count dot badges / quick add */}
                  <div className="flex justify-between items-center text-[10px] font-mono text-stone-400 pt-0.5">
                    {hasOrders ? (
                      <span className="font-bold text-stone-600 text-[10px]">
                        {cell.orders.length} {cell.orders.length === 1 ? (isEn ? 'apt' : 'agend.') : (isEn ? 'apts' : 'agend.')}
                      </span>
                    ) : (
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-stone-400">
                        {isEn ? 'Free' : 'Livre'}
                      </span>
                    )}

                    {onNewAppointment && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNewAppointment(cell.dateStr, '09:00');
                        }}
                        className="opacity-0 group-hover:opacity-100 p-1 hover:bg-stone-200 rounded text-stone-700 transition-all cursor-pointer"
                        title={isEn ? 'New appointment on this day' : 'Novo agendamento neste dia'}
                      >
                        <Plus size={12} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Selected Day Details Panel */}
          <div className="mt-6 p-4 sm:p-6 bg-stone-50 rounded-2xl border border-stone-200 space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center font-bold">
                  {new Date(selectedDate + 'T12:00:00').getDate()}
                </div>
                <div>
                  <h4 className="font-serif font-bold text-base text-stone-900">
                    {isEn ? 'Day Schedule:' : 'Agendamentos do dia:'} {getHeaderTitle()}
                  </h4>
                  <p className="text-xs text-stone-500 font-medium">
                    {dayOrders.length} {dayOrders.length === 1 ? (isEn ? 'appointment' : 'agendamento') : (isEn ? 'appointments' : 'agendamentos')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setViewMode('day')}
                  className="px-4 py-2 bg-stone-900 text-white rounded-xl text-xs font-bold hover:bg-stone-800 transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Clock size={14} />
                  <span>{isEn ? 'Open Daily View' : 'Ver Horários do Dia'}</span>
                </button>

                {onNewAppointment && (
                  <button
                    type="button"
                    onClick={() => onNewAppointment(selectedDate, '09:00')}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                    style={{ backgroundColor: settings.primaryColor }}
                  >
                    <Plus size={14} />
                    <span>{isEn ? 'New Booking' : 'Novo Agendamento'}</span>
                  </button>
                )}
              </div>
            </div>

            {dayOrders.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {dayOrders.map((order) => (
                  <div
                    key={order.id}
                    onClick={() => onSelectOrder?.(order)}
                    className="p-3.5 bg-white rounded-xl border border-stone-200 shadow-sm hover:shadow-md transition-all cursor-pointer space-y-2 hover:border-stone-400"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h5 className="font-bold text-sm text-stone-900">{order.customerName}</h5>
                        <p className="text-xs text-stone-500 font-mono">{order.phone}</p>
                      </div>
                      <span className={cn(
                        "text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md",
                        order.status === 'completed' 
                          ? "bg-emerald-100 text-emerald-800" 
                          : "bg-stone-100 text-stone-700"
                      )}>
                        {order.appointmentTime || 'N/A'}
                      </span>
                    </div>

                    <div className="text-xs text-stone-600 truncate flex items-center gap-1">
                      <Sparkles size={11} className="text-stone-400 shrink-0" />
                      <span>{order.items?.map(i => i.title).join(', ') || 'Procedimento'}</span>
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex justify-between items-center text-xs">
                      <span className="font-mono font-bold text-stone-800">
                        {currencySymbol} {(order.total || 0).toFixed(2)}
                      </span>
                      <span className="text-[10px] font-bold text-stone-400 uppercase">
                        {order.status === 'completed' ? (isEn ? 'Completed' : 'Finalizado') : (isEn ? 'Pending' : 'Pendente')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-stone-400 italic py-2">
                {isEn ? 'No appointments scheduled for this date.' : 'Nenhum agendamento marcado para esta data.'}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* 2. WEEK VIEW (SEMANAL)                                     */}
      {/* ========================================================== */}
      {viewMode === 'week' && (
        <div className="p-4 sm:p-6 space-y-4">
          {/* Weekday Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-7 gap-3">
            {currentWeekDays.map((dayItem, idx) => {
              const dayDateStr = dayItem.dateStr;
              const isHoliday = isHolidayForDate(dayDateStr);
              const schedule = getWorkingHoursForDate(dayDateStr);
              const dayAppts = orders.filter(o => o.status !== 'cancelled' && (o.appointmentDate === dayDateStr || o.pickupDate === dayDateStr));
              const locale = isEn ? 'en-US' : isEs ? 'es-ES' : 'pt-BR';
              const dayName = dayItem.dateObj.toLocaleDateString(locale, { weekday: 'short' });
              const monthName = dayItem.dateObj.toLocaleDateString(locale, { month: 'short' });

              return (
                <div
                  key={idx}
                  className={cn(
                    "rounded-2xl border flex flex-col justify-between p-3.5 transition-all",
                    dayItem.isSelected
                      ? "ring-2 ring-stone-900 border-stone-900 bg-stone-50/90 shadow-md"
                      : dayItem.isToday
                      ? "border-amber-400 bg-amber-50/20"
                      : "bg-white border-stone-200 hover:border-stone-300 shadow-sm"
                  )}
                >
                  {/* Card Header */}
                  <div 
                    className="cursor-pointer pb-2 border-b border-stone-100 flex items-center justify-between"
                    onClick={() => setSelectedDate(dayDateStr)}
                  >
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-stone-400 block">
                        {dayName}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={cn(
                          "w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-mono",
                          dayItem.isToday ? "bg-stone-900 text-white" : "text-stone-800"
                        )}>
                          {dayItem.dateObj.getDate()}
                        </span>
                        <span className="text-[11px] text-stone-400">{monthName}</span>
                      </div>
                    </div>

                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 font-mono">
                      {dayAppts.length}
                    </span>
                  </div>

                  {/* Day Status or Appointments List */}
                  <div className="my-3 space-y-2 flex-grow">
                    {isHoliday ? (
                      <div className="p-2.5 rounded-xl bg-red-50 text-red-700 text-center text-[10px] font-bold">
                        {isEn ? 'Closed / Holiday' : 'Fechado / Feriado'}
                      </div>
                    ) : !schedule.isOpen ? (
                      <div className="p-2.5 rounded-xl bg-stone-100 text-stone-500 text-center text-[10px] font-bold">
                        {isEn ? 'Closed' : 'Fechado'}
                      </div>
                    ) : dayAppts.length > 0 ? (
                      <div className="space-y-1.5">
                        {dayAppts.map((order) => (
                          <div
                            key={order.id}
                            onClick={() => onSelectOrder?.(order)}
                            className={cn(
                              "p-2 rounded-xl text-xs border transition-all cursor-pointer hover:scale-[1.02] shadow-xs",
                              order.status === 'completed'
                                ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                                : "bg-stone-50 border-stone-200 text-stone-900 hover:bg-stone-100"
                            )}
                          >
                            <div className="flex justify-between items-center text-[10px] font-mono font-bold">
                              <span>{order.appointmentTime || '00:00'}</span>
                              <span className={order.status === 'completed' ? 'text-emerald-700' : 'text-stone-500'}>
                                {order.status === 'completed' ? '✓' : '•'}
                              </span>
                            </div>
                            <div className="font-bold text-xs truncate mt-0.5">{order.customerName}</div>
                            <div className="text-[10px] text-stone-500 truncate">
                              {order.items?.map(i => i.title).join(', ') || 'Procedimento'}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="py-6 text-center text-[11px] text-stone-300 italic">
                        {isEn ? 'No bookings' : 'Sem agendamentos'}
                      </div>
                    )}
                  </div>

                  {/* Card Footer: Fast Switch to Day or Add Booking */}
                  <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(dayDateStr);
                        setViewMode('day');
                      }}
                      className="text-[10px] font-bold text-stone-600 hover:text-stone-900 transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      <Eye size={12} />
                      <span>{isEn ? 'Daily View' : 'Ver Dia'}</span>
                    </button>

                    {onNewAppointment && schedule.isOpen && !isHoliday && (
                      <button
                        type="button"
                        onClick={() => onNewAppointment(dayDateStr, '09:00')}
                        className="p-1.5 hover:bg-stone-100 rounded-lg text-stone-700 transition-colors cursor-pointer"
                        title={isEn ? 'Add appointment' : 'Adicionar agendamento'}
                      >
                        <Plus size={14} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================== */}
      {/* 3. DAILY VIEW (DO DIA)                                     */}
      {/* ========================================================== */}
      {viewMode === 'day' && (
        <div>
          {/* Professional Salon Department Info Header */}
          <div className="grid grid-cols-[80px_1fr] sm:grid-cols-[100px_1fr] border-b border-stone-200 bg-stone-50/70">
            <div className="p-3 flex items-center justify-center border-r border-stone-200 text-stone-400">
              <Clock size={16} />
            </div>
            <div className="p-3 sm:p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full overflow-hidden border-2 border-stone-300 shadow-sm bg-white shrink-0">
                  <img
                    src={settings.hairIcon || settings.logo || 'https://i.ibb.co/C3yNR5zM/black-hair.png'}
                    alt={settings.brandName || 'Salon'}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="text-left">
                  <h4 className="font-serif font-bold text-sm sm:text-base text-stone-900 uppercase tracking-wide">
                    {settings.brandName || 'ESTÚDIO DE BELEZA'}
                  </h4>
                  <span className="text-[10px] font-bold text-stone-500 uppercase tracking-widest block">
                    {settings.hairLabel || (isEn ? 'Hair' : 'Cabelo')} • {dayOrders.length} {dayOrders.length === 1 ? (isEn ? 'booking' : 'agendamento') : (isEn ? 'bookings' : 'agendamentos')}
                  </span>
                </div>
              </div>

              {onNewAppointment && (
                <button
                  type="button"
                  onClick={() => onNewAppointment(selectedDate, '09:00')}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm hover:opacity-95 transition-all flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: settings.primaryColor }}
                >
                  <Plus size={14} />
                  <span>{isEn ? 'New Appointment' : 'Novo Agendamento'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Calendar Body */}
          {isHolidayForDate(selectedDate) ? (
            <div className="p-12 text-center bg-red-50/60 border-b border-red-100">
              <div className="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto mb-3">
                <CalendarIcon size={28} />
              </div>
              <h4 className="text-lg font-bold text-red-800 uppercase tracking-wider">
                {isEn ? 'BLOCKED / HOLIDAY' : 'DIA BLOQUEADO / FERIADO'}
              </h4>
              <p className="text-xs text-red-600 font-medium mt-1">
                {isEn ? 'The studio is closed for appointments on this date.' : 'O estúdio está fechado para agendamentos nesta data.'}
              </p>
            </div>
          ) : !getWorkingHoursForDate(selectedDate).isOpen ? (
            <div className="p-12 text-center bg-stone-100/60 border-b border-stone-200">
              <div className="w-16 h-16 rounded-full bg-stone-200 text-stone-600 flex items-center justify-center mx-auto mb-3">
                <Clock size={28} />
              </div>
              <h4 className="text-lg font-bold text-stone-700 uppercase tracking-wider">
                {isEn ? 'CLOSED DAY' : 'ESTÚDIO FECHADO'}
              </h4>
              <p className="text-xs text-stone-500 font-medium mt-1">
                {isEn ? 'According to your configured working hours.' : 'Conforme a configuração de horário de atendimento.'}
              </p>
            </div>
          ) : (
            <div className="max-h-[550px] overflow-y-auto divide-y divide-stone-100">
              {timeSlots.map((slot) => {
                const slotMinutes = timeToMinutes(slot);
                
                // Find orders that start at or overlap this time slot
                const slotOrders = dayOrders.filter(order => {
                  const startMin = timeToMinutes(order.appointmentTime || '');
                  const totalDur = order.items?.reduce((acc, i) => acc + (i.duration || 30) * i.quantity, 0) || 30;
                  const endMin = startMin + totalDur;
                  return slotMinutes >= startMin && slotMinutes < endMin;
                });

                const startingOrders = dayOrders.filter(order => {
                  const startMin = timeToMinutes(order.appointmentTime || '');
                  return Math.abs(startMin - slotMinutes) < 15;
                });

                return (
                  <div
                    key={slot}
                    className="grid grid-cols-[80px_1fr] sm:grid-cols-[100px_1fr] min-h-[52px] group hover:bg-stone-50/80 transition-colors"
                  >
                    {/* Time Column */}
                    <div className="p-3 border-r border-stone-200/80 text-[11px] font-mono font-bold text-stone-500 flex items-center justify-center bg-stone-50/40">
                      {formatTimeSlot(slot)}
                    </div>

                    {/* Appointment / Slot Column */}
                    <div className="p-1.5 sm:p-2 relative flex flex-col justify-center">
                      {startingOrders.length > 0 ? (
                        <div className="space-y-1.5 w-full">
                          {startingOrders.map((order) => {
                            const totalDur = order.items?.reduce((acc, i) => acc + (i.duration || 30) * i.quantity, 0) || 30;
                            const isCompleted = order.status === 'completed';

                            return (
                              <div
                                key={order.id}
                                onClick={() => onSelectOrder?.(order)}
                                className={cn(
                                  "p-3 rounded-2xl border transition-all cursor-pointer shadow-sm hover:shadow-md flex flex-col sm:flex-row justify-between sm:items-center gap-2",
                                  isCompleted
                                    ? "bg-emerald-50/90 border-emerald-200 text-emerald-950"
                                    : "bg-white border-stone-300 text-stone-900 hover:border-stone-400"
                                )}
                              >
                                <div className="flex items-center gap-3">
                                  <div className={cn(
                                    "w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                                    isCompleted ? "bg-emerald-200 text-emerald-800" : "bg-stone-900 text-white"
                                  )}>
                                    {isCompleted ? <CheckCircle2 size={16} /> : order.customerName.charAt(0).toUpperCase()}
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-sm leading-tight">{order.customerName}</span>
                                      {order.phone && (
                                        <span className="text-[10px] opacity-60 font-mono hidden sm:inline">
                                          ({order.phone})
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] opacity-75 flex items-center gap-1.5 flex-wrap mt-0.5">
                                      <Sparkles size={11} className="opacity-60 shrink-0" />
                                      <span>{order.items?.map(i => i.title).join(', ') || 'Serviço sob consulta'}</span>
                                      <span className="font-bold">({totalDur} min)</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 self-end sm:self-auto">
                                  <span className={cn(
                                    "text-[10px] font-extrabold uppercase px-2.5 py-1 rounded-full tracking-wider",
                                    isCompleted ? "bg-emerald-200/70 text-emerald-800" : "bg-stone-100 text-stone-700 border border-stone-300"
                                  )}>
                                    {isCompleted ? (isEn ? 'Completed' : 'Finalizado') : `${order.appointmentTime || slot}`}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : slotOrders.length > 0 ? (
                        <div className="w-full h-full min-h-[36px] bg-stone-100/60 rounded-xl border border-dashed border-stone-300/80 flex items-center px-3 text-[11px] text-stone-400 italic">
                          <span>{slotOrders[0].customerName} ({isEn ? 'in progress...' : 'em atendimento...'})</span>
                        </div>
                      ) : (
                        <div className="w-full h-full min-h-[36px] flex items-center justify-between px-3 text-stone-300 group-hover:text-stone-500 transition-colors">
                          <span className="text-[11px] font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                            {isEn ? 'Available slot' : 'Horário livre'}
                          </span>
                          {onNewAppointment && (
                            <button
                              type="button"
                              onClick={() => onNewAppointment(selectedDate, slot)}
                              className="opacity-0 group-hover:opacity-100 text-[10px] font-bold bg-white text-stone-800 border border-stone-300 hover:bg-stone-900 hover:text-white px-2.5 py-1 rounded-lg transition-all flex items-center gap-1 shadow-sm cursor-pointer"
                            >
                              <Plus size={12} /> {isEn ? 'Book' : 'Agendar'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
