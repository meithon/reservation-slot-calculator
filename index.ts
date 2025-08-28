function main() {
    // 予約時間帯の定義
    const timeSlot = new TimeSlot(
        // 9:00 - 18:00が予約可能
        new HourAndMinute(9, 0),
        new HourAndMinute(18, 0),
        30 // 30分間隔に枠を作る
    );

    // 予約不可能な時間を定義
    const blockedRanges = [
        // 10:00 - 11:00と13:00 - 13:30が予約不可能
        {

            start: new HourAndMinute(10, 0),
            end: new HourAndMinute(11, 0)
        },
        {
            start: new HourAndMinute(13, 0),
            end: new HourAndMinute(13, 30)
        }
    ]
    // 営業時間帯とは別に予約が可能な時間を定義
    // 特定の施術ができるスタッフなどによる予約時間の絞り混みを想定したデータ
    const availableRanges = [{
        start: new HourAndMinute(9, 0),
        end: new HourAndMinute(17, 30)
    }]

    // 以上の条件で予約可能な時間を計算する
    const availableSlots = timeSlot.calculateAvailableTimes(
        availableRanges,
        blockedRanges
    )

    // 枠の開始時刻と終了時刻、予約可能かをもったオブジェクトが配列で返されるので、
    // それを元にして、枠を表示する
    for (const timeSlot of availableSlots) {
        console.log(`${timeSlot.start.toString()} - ${timeSlot.end.toString()} : ${timeSlot.isAvailable ? "o" : "-"}`);
    }

    // 以上の条件のまとめ:
    // 9:00 - 18:00で30分間隔に枠を作る
    // availableRangesによる9:00 - 17:30が予約可能
    // blockedRangesによる10:00 - 11:00と13:00 - 13:30は予約不可能
    //
    // 結果(実際の出力結果):
    // > 9:00 - 9:30 : o
    // > 9:30 - 10:00 : o
    // > 10:00 - 10:30 : -
    // > 10:30 - 11:00 : -
    // > 11:00 - 11:30 : o
    // > 11:30 - 12:00 : o
    // > 12:00 - 12:30 : o
    // > 12:30 - 13:00 : o
    // > 13:00 - 13:30 : -
    // > 13:30 - 14:00 : o
    // > 14:00 - 14:30 : o
    // > 14:30 - 15:00 : o
    // > 15:00 - 15:30 : o
    // > 15:30 - 16:00 : o
    // > 16:00 - 16:30 : o
    // > 16:30 - 17:00 : o
    // > 17:00 - 17:30 : o
    // > 17:30 - 18:00 : -
}

export class TimeSlot {
    readonly slotsLength: number;
    readonly allSlots: number;
    readonly start: HourAndMinute;
    readonly intervalMinutes: number;

    constructor(
        start: HourAndMinute,
        end: HourAndMinute,
        intervalMinutes: number
    ) {
        this.start = start;
        this.intervalMinutes = intervalMinutes;
        this.slotsLength = this.calculateTimeSlots(
            intervalMinutes,
            start,
            end
        )
        this.allSlots = 2 ** this.slotsLength - 1
    }

    public calculateAvailableTimes(
        availableRanges: {
            start: HourAndMinute,
            end: HourAndMinute
        }[],
        blockedRanges: {
            start: HourAndMinute,
            end: HourAndMinute
        }[]
    ): Array<{
        start: HourAndMinute,
        end: HourAndMinute
        isAvailable: boolean
    }> {
        const results = this.calculateAvailableSlots(
            [
                this.allSlots,
                ...availableRanges.map(range => this.calculateBitMapFromTimeRange(
                    range.start,
                    range.end
                ))
            ],
            blockedRanges.map(range => this.calculateBitMapFromTimeRange(
                range.start,
                range.end
            ))
        )
        // 実際のビットをデバッグできる
        // displayBits(results, this.slotsLength)
        const timeRanges = this.slotsToDateRanges()
        return timeRanges.map((range, index) => ({
            start: range.start,
            end: range.end,
            isAvailable: getBit(results, index) === 1
        }))
    }

    private calculateAvailableSlots(
        availableSlots: number[],
        blockedSlots: number[],
    ): number {
        let result = this.allSlots;

        // 利用可能な時間帯の絞り込み（AND演算）
        for (const availableSlot of availableSlots) {
            result = result & availableSlot;
        }

        // 予約不可能な時間帯の除外（AND NOT演算）
        for (const blockedSlot of blockedSlots) {
            result = result & ~blockedSlot;
        }

        return result;
    }


    private slotsToDateRanges() {
        function slotIndexToDate(
            slotIndex: number,
            startTime: HourAndMinute,
            intervalMinutes: number
        ): HourAndMinute {
            const startMinutes = startTime.toMinutes()
            const totalMinutes = startMinutes + (slotIndex * intervalMinutes);

            const hours = Math.floor(totalMinutes / 60);
            const minutes = totalMinutes % 60;

            // 24時間を超える場合はエラー
            if (hours > 24) {
                throw new Error(`計算結果が24時間を超えました: ${hours}:${minutes}`);
            }

            return new HourAndMinute(hours, minutes);
        }

        return [...Array(this.slotsLength).keys()].map(index => {
            const start = slotIndexToDate(index, this.start, this.intervalMinutes);
            const end = slotIndexToDate(index + 1, this.start, this.intervalMinutes);
            return { start, end };
        });
    }

    private calculateBitMapFromTimeRange(
        start: HourAndMinute,
        end: HourAndMinute
    ): number {
        const startMinutes = start.toMinutes()
        const endMinutes = end.toMinutes()
        const rangeStartMinutes = this.start.toMinutes()

        const startIndex = Math.floor(
            (startMinutes - rangeStartMinutes) / this.intervalMinutes
        )
        const endIndex = Math.floor(
            (endMinutes - rangeStartMinutes) / this.intervalMinutes
        )

        const clampedStartIndex = Math.max(0, Math.min(startIndex, this.slotsLength - 1))
        // 終了時刻は排他的なので -1 する
        const clampedEndIndex = Math.max(0, Math.min(endIndex - 1, this.slotsLength - 1))

        if (clampedStartIndex > clampedEndIndex || startMinutes >= endMinutes) {
            throw new Error('範囲外の時間範囲です')
        }

        const bitsCount = clampedEndIndex - clampedStartIndex + 1
        const mask = (2 ** bitsCount - 1) << clampedStartIndex

        return mask
    }

    private calculateTimeSlots(
        intervalMinutes: number,
        start: HourAndMinute,
        end: HourAndMinute,
    ): number {
        if (intervalMinutes <= 0) {
            throw new Error(`間隔は正の数で指定してください: ${intervalMinutes}`);
        }

        const startMinutes = start.toMinutes();
        const endMinutes = end.toMinutes();

        if (endMinutes <= startMinutes) {
            throw new Error(`終了時刻は開始時刻より後である必要があります`);
        }

        const totalMinutes = endMinutes - startMinutes;

        if (totalMinutes % intervalMinutes !== 0) {
            throw new Error(
                `総時間${totalMinutes}分は${intervalMinutes}分間隔で割り切れません`
            );
        }

        return totalMinutes / intervalMinutes;
    }
}

function getBit(value: number, index: number): number {
    return (value & (1 << index)) !== 0 ? 1 : 0;
}


function displayBits(bits: number, length: number): void {
    console.log(`0b${bits.toString(2).padStart(length, '0')}`);
}

class HourAndMinute {
    constructor(
        public h: number,
        public m: number
    ) {
        this.validateDate(this);
    }

    public toMinutes(): number {
        return this.h * 60 + this.m;
    }

    private validateDate(date: HourAndMinute): void {
        if (date.h < 0 || date.h > 24) {
            throw new Error(`時間は0-24の範囲で指定してください: ${date.h}`);
        }
        if (date.m < 0 || date.m > 60) {
            throw new Error(`分は0-60の範囲で指定してください: ${date.m}`);
        }
    }

    public toString(): string {
        return `${this.h}:${this.m.toString().padStart(2, '0')}`
    }
}

main()
