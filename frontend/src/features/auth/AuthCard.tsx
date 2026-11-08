import { chakra, type HTMLChakraProps } from '@chakra-ui/react';

/** The card shared by every login and registration page. */
export default function AuthCard(props: HTMLChakraProps<'form'>) {
  return (
    <chakra.form
      w="full"
      maxW="md"
      mx="auto"
      my={{ base: 0, md: 8 }}
      p={{ base: 5, md: 8 }}
      bg="bg.subtle"
      borderWidth="1px"
      borderColor="border"
      borderRadius="xl"
      noValidate
      {...props}
    />
  );
}
