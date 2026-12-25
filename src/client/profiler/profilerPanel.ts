import type { Cost, Profile } from './profiler.ts';
import { CPU_SECTIONS, GPU_PASSES, profiler } from './profiler.ts';

const STORED_AS = 'entailorment-profiler';

const format = (ms: number) => ms.toFixed(2);

/**
 * Where the time of a frame goes, below the frame rate. The bars are parts of a whole frame. Each line keeps its
 * place, so that one can watch it. It stays on when the page reloads.
 */
export function createProfilerPanel(host: HTMLElement) {
    const element = document.createElement('div');
    element.id = 'profiler';
    host.append(element);

    const addLine = (name: string, className: string) => {
        const line = document.createElement('div');
        line.className = className;
        const [label, mean, worst] = ['name', 'mean', 'worst'].map((part) => {
            const cell = document.createElement('span');
            cell.className = part;
            line.append(cell);
            return cell;
        }) as [HTMLElement, HTMLElement, HTMLElement];
        label.textContent = name;
        element.append(line);
        return {
            say(first: string, second = '') {
                mean.textContent = first;
                worst.textContent = second;
            },
            show(cost: Cost, whole: number) {
                mean.textContent = format(cost.mean);
                worst.textContent = format(cost.worst);
                line.style.setProperty('--part', `${Math.min(1, cost.mean / whole) * 100}%`);
            },
        };
    };
    const addGroup = <Name extends string>(
        title: string,
        names: Readonly<Record<Name, string>>,
        unknown: string,
    ) => {
        const head = addLine(title, 'head');
        const lines = (Object.entries(names) as [Name, string][]).map(
            ([name, label]) => [name, addLine(label, 'line')] as const,
        );
        head.say('…');
        return (costs: Readonly<Record<Name, Cost>> | undefined, whole: number) => {
            if (!costs) {
                head.say(unknown);
                return;
            }
            const total = lines.reduce((sum, [name]) => sum + costs[name].mean, 0);
            head.say(`${format(total)} of ${format(whole)} ms`, 'worst');
            for (const [name, line] of lines) line.show(costs[name], whole);
        };
    };
    const showCpu = addGroup('CPU', CPU_SECTIONS, 'unknown');
    const waiting = addLine('Until the next frame', 'line');
    const showGpu = addGroup('GPU', GPU_PASSES, 'not told by this browser');

    profiler.onProfile = ({ interval, cpu, wait, gpu }: Profile) => {
        showCpu(cpu, interval.mean);
        waiting.show(wait, interval.mean);
        showGpu(gpu, interval.mean);
    };
    const set = (isOn: boolean) => {
        profiler.isOn = isOn;
        element.hidden = !isOn;
    };
    set(localStorage.getItem(STORED_AS) === 'true');
    return {
        get isOn() {
            return profiler.isOn;
        },
        toggle() {
            set(!profiler.isOn);
            localStorage.setItem(STORED_AS, `${profiler.isOn}`);
        },
    };
}
