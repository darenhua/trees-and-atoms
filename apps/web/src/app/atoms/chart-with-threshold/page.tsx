"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";

interface ChartDataPoint {
  month: string;
  value: number;
  threshold: number;
}

const THRESHOLD_VALUE = 500;

const chartData: ChartDataPoint[] = [
  { month: "January", value: 186, threshold: THRESHOLD_VALUE },
  { month: "February", value: 305, threshold: THRESHOLD_VALUE },
  { month: "March", value: 237, threshold: THRESHOLD_VALUE },
  { month: "April", value: 473, threshold: THRESHOLD_VALUE },
  { month: "May", value: 609, threshold: THRESHOLD_VALUE },
  { month: "June", value: 514, threshold: THRESHOLD_VALUE },
];

const chartConfig = {
  value: {
    label: "Value",
    color: "var(--chart-1)",
  },
  threshold: {
    label: "Threshold",
    color: "var(--chart-2)",
  },
} satisfies ChartConfig;

export default function ChartWithThresholdPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-8">
      <Card className="w-full max-w-2xl">
        <CardHeader>
          <CardTitle>Value vs Threshold</CardTitle>
          <CardDescription>
            Tracking values against a threshold of {THRESHOLD_VALUE}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={chartConfig}>
            <AreaChart
              accessibilityLayer
              data={chartData}
              margin={{
                left: 12,
                right: 12,
                top: 12,
                bottom: 12,
              }}
            >
              <CartesianGrid vertical={false} />
              <XAxis
                axisLine={false}
                dataKey="month"
                tickFormatter={(value) => value.slice(0, 3)}
                tickLine={false}
                tickMargin={8}
              />
              <YAxis axisLine={false} tickLine={false} tickMargin={8} />
              <ChartTooltip content={<ChartTooltipContent />} cursor={false} />
              <defs>
                <linearGradient id="fillValue" x1="0" x2="0" y1="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--color-value)"
                    stopOpacity={0.8}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--color-value)"
                    stopOpacity={0.1}
                  />
                </linearGradient>
              </defs>
              <ReferenceLine
                label={{
                  value: "Threshold",
                  position: "insideTopRight",
                  fill: "var(--color-threshold)",
                  fontSize: 12,
                }}
                stroke="var(--color-threshold)"
                strokeDasharray="5 5"
                strokeWidth={2}
                y={THRESHOLD_VALUE}
              />
              <Area
                dataKey="value"
                fill="url(#fillValue)"
                fillOpacity={0.4}
                stroke="var(--color-value)"
                strokeWidth={2}
                type="natural"
              />
            </AreaChart>
          </ChartContainer>
        </CardContent>
        <CardFooter>
          <div className="flex w-full items-start gap-2 text-sm">
            <div className="grid gap-2">
              <div className="flex items-center gap-2 font-medium leading-none">
                Values crossing threshold in recent months
              </div>
              <div className="flex items-center gap-2 text-muted-foreground leading-none">
                January - June 2024
              </div>
            </div>
          </div>
        </CardFooter>
      </Card>
    </div>
  );
}
