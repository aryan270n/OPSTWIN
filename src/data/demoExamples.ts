import type { DemoExample } from '../types/opstwin';

export const DEMO_EXAMPLES: DemoExample[] = [
  {
    id: 'demo-python-average',
    title: 'Python: Empty List Division Crash',
    subtitle: 'Calculates numeric average but throws ZeroDivisionError on empty input',
    language: 'python',
    fileName: 'metrics_aggregator.py',
    bugType: 'Unhandled Edge Case · ZeroDivisionError',
    severity: 'Critical',
    brokenCode: `def calculate_average(numbers):
    total = sum(numbers)
    return total / len(numbers)

print(calculate_average([10, 20, 30]))
print(calculate_average([]))`,
    testCases: [
      {
        id: 'py-tc-1',
        name: 'Standard positive list',
        input: 'calculate_average([10, 20, 30])',
        expectedOutput: '20',
      },
      {
        id: 'py-tc-2',
        name: 'Empty list edge case',
        input: 'calculate_average([])',
        expectedOutput: '0',
      },
      {
        id: 'py-tc-3',
        name: 'Decimal result check',
        input: 'calculate_average([5, 10])',
        expectedOutput: '7.5',
      },
    ],
    harnessNote: 'Tests both populated datasets and empty-list boundary behavior.',
  },
  {
    id: 'demo-js-async',
    title: 'JavaScript: Async Execution Race Bug',
    subtitle: 'Array.forEach ignores awaited Promises and returns an empty array early',
    language: 'javascript',
    fileName: 'batchOrderProcessor.js',
    bugType: 'Concurrency · Unawaited Async Callback',
    severity: 'High',
    brokenCode: `async function fetchPrices(ids) {
  const results = [];
  ids.forEach(async (id) => {
    const price = await Promise.resolve(id * 15);
    results.push(price);
  });
  return results;
}

console.log(await fetchPrices([1, 2, 3]));`,
    testCases: [
      {
        id: 'js-tc-1',
        name: 'Resolve ordered price list',
        input: 'await fetchPrices([1, 2, 3])',
        expectedOutput: '[15,30,45]',
      },
      {
        id: 'js-tc-2',
        name: 'Handle empty order batch',
        input: 'await fetchPrices([])',
        expectedOutput: '[]',
      },
    ],
    harnessNote: 'Runs in an isolated browser Web Worker to verify real Promise resolution.',
  },
  {
    id: 'demo-cpp-bounds',
    title: 'C++: Array Out-of-Bounds Read',
    subtitle: 'Off-by-one loop condition reads past allocated array boundary at index n',
    language: 'cpp',
    fileName: 'array_checksum.cpp',
    bugType: 'Memory Safety · Off-by-One Buffer Read',
    severity: 'Critical',
    brokenCode: `#include <iostream>
using namespace std;

int sumArray(int arr[], int n) {
    int total = 0;
    for (int i = 0; i <= n; i++) {
        total += arr[i];
    }
    return total;
}

int main() {
    int data[] = {4, 8, 15, 16};
    cout << sumArray(data, 4) << endl;
    return 0;
}`,
    testCases: [
      {
        id: 'cpp-tc-1',
        name: 'Sum 4-element buffer safely',
        input: 'sumArray({4, 8, 15, 16}, 4)',
        expectedOutput: '43',
      },
      {
        id: 'cpp-tc-2',
        name: 'Single-element boundary',
        input: 'sumArray({99}, 1)',
        expectedOutput: '99',
      },
    ],
    harnessNote: 'Bounds-checked C++ sandbox intercepts out-of-range array reads deterministically.',
  },
];
